const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { randomUUID } = crypto;
const mysql = require('mysql2/promise');
const Redis = require('ioredis');

const BASE = 'http://127.0.0.1:3001';
const GW = 'dev_gateway_secret_change_me';
const PAYMENT_SECRET = 'dev_payment_secret_change_me';
const PRICE_CENTS = Number(process.env.TICKET_PRICE_CENTS || 25000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tag = Date.now();

let passed = 0;
function ok(name) { passed++; console.log(`PASS ${passed}. ${name}`); }
function pay(o) {
  const payload = Buffer.from(JSON.stringify({
    status: 'SUCCESS', exp: Math.floor(Date.now() / 1000) + 3600, ...o,
  })).toString('base64url');
  return `${payload}.${crypto.createHmac('sha256', PAYMENT_SECRET).update(payload).digest('base64url')}`;
}
async function api(method, path, userId, body, prefix = '/bookings') {
  const headers = { 'Content-Type': 'application/json', 'x-gateway-secret': GW };
  if (userId) headers['x-user-id'] = userId;
  const res = await fetch(BASE + prefix + path, {
    method, headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
}
function expect(res, status, label) {
  assert.equal(res.status, status, `${label}: ${res.status} ${JSON.stringify(res.body)}`);
}
const key = (event, seat) => `seatlock:${event}:${seat}`;

(async () => {
  const db = await mysql.createConnection({
    host: '127.0.0.1', port: 3306, user: 'root', password: '', database: 'gdg_booking',
  });
  const redis = new Redis({ host: '127.0.0.1', port: 6379 });
  await db.query('SELECT 1');
  assert.equal(await redis.ping(), 'PONG');
  ok('Real Redis PONG and MySQL SELECT 1');

  const [tables] = await db.query("SHOW TABLES FROM gdg_booking");
  assert.deepEqual(tables.map((t) => Object.values(t)[0]).sort(), ['booking_seats', 'bookings', 'users']);
  const [fk] = await db.query(
    "SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA='gdg_booking' AND TABLE_NAME='bookings' AND CONSTRAINT_TYPE='FOREIGN KEY' AND CONSTRAINT_NAME='fk_bookings_user'",
  );
  assert.equal(fk.length, 1);
  await db.query("INSERT IGNORE INTO users (id, email) VALUES ('user-1','user-1@test.local'),('user-2','user-2@test.local')");
  ok('Schema has users, bookings, booking_seats and fk_bookings_user');

  let r = await fetch(BASE + '/health');
  expect({ status: r.status, body: await r.json() }, 200, 'health');
  assert.equal((await fetch(BASE + '/bookings/history')).status, 401);
  ok('Health 200 and unauthenticated request 401');

  expect(await api('post', '/lock-seat', 'user-1', '{bad json'), 400, 'invalid JSON');
  expect(await api('post', '/lock-seat', 'user-1', { eventId: '', seatIds: [] }), 400, 'invalid body');
  ok('Invalid JSON and invalid fields return 400');

  // Locking (also verifies /api/bookings backward-compatible prefix)
  const lock = await api('post', '/lock-seat', 'user-1', { eventId: `E${tag}`, seatIds: ['A1', 'A2'] });
  expect(lock, 201, 'lock seats');
  assert.equal(lock.body.amountCents, 2 * PRICE_CENTS);
  assert.equal(await redis.get(key(`E${tag}`, 'A1')), `user-1:${lock.body.attemptToken}`);
  const ttl = await redis.ttl(key(`E${tag}`, 'A1'));
  assert.ok(ttl > 290 && ttl <= 300);
  ok(`Lock stored with owner token, amountCents for 2 seats, real TTL ${ttl}s`);

  const dup = await api('post', '/lock-seat', 'user-2', { eventId: `E${tag}`, seatIds: ['A1'] });
  expect(dup, 409, 'duplicate lock');
  assert.deepEqual(dup.body.unavailableSeats, ['A1']);
  ok('409 conflict includes unavailableSeats and preserves owner lock');

  await api('post', '/lock-seat', 'user-2', { eventId: `RB${tag}`, seatIds: ['R1'] });
  const partial = await api('post', '/lock-seat', 'user-1', { eventId: `RB${tag}`, seatIds: ['R1', 'FREE'] });
  expect(partial, 409, 'partial rollback');
  assert.deepEqual(partial.body.unavailableSeats, ['R1']);
  assert.equal(await redis.get(key(`RB${tag}`, 'FREE')), null);
  ok('Partial rollback releases only this attempt locks and reports unavailableSeats');

  const race = await Promise.all([
    api('post', '/lock-seat', 'user-1', { eventId: `RACE${tag}`, seatIds: ['X1'] }),
    api('post', '/lock-seat', 'user-2', { eventId: `RACE${tag}`, seatIds: ['X1'] }),
  ]);
  assert.deepEqual(race.map((x) => x.status).sort(), [201, 409]);
  ok('Concurrent lock of same seat returns one 201 and one 409');

  // Payment verification
  const bad = pay({ paymentId: `pbad${tag}`, userId: 'user-1', eventId: `E${tag}`, amountCents: PRICE_CENTS, status: 'FAILED' });
  const wrongUser = pay({ paymentId: `pwrong${tag}`, userId: 'user-2', eventId: `E${tag}`, amountCents: PRICE_CENTS });
  const expiredToken = pay({ paymentId: `pexp${tag}`, userId: 'user-1', eventId: `E${tag}`, amountCents: PRICE_CENTS, exp: 1 });
  for (const [name, token] of [['FAILED', bad], ['wrong user', wrongUser], ['expired', expiredToken], ['tampered', bad + 'x']]) {
    expect(await api('post', '/confirm', 'user-1', {
      eventId: `E${tag}`, seatIds: ['A1'], attemptToken: lock.body.attemptToken, paymentToken: token,
    }), 402, name);
  }
  ok('Payment signature, status, ownership and expiry checks all return 402');

  // Confirm + amountCents/seat-count check
  const wrongAmount = pay({ paymentId: `pamt${tag}`, userId: 'user-1', eventId: `E${tag}`, amountCents: PRICE_CENTS });
  expect(await api('post', '/confirm', 'user-1', {
    eventId: `E${tag}`, seatIds: ['A1', 'A2'], attemptToken: lock.body.attemptToken, paymentToken: wrongAmount,
  }), 402, 'amount mismatch');

  const goodPay = pay({ paymentId: `pok${tag}`, userId: 'user-1', eventId: `E${tag}`, amountCents: 2 * PRICE_CENTS });
  const confirm = await api('post', '/confirm', 'user-1', {
    eventId: `E${tag}`, seatIds: ['A1', 'A2'], attemptToken: lock.body.attemptToken, paymentToken: goodPay,
  });
  expect(confirm, 201, 'confirm');
  assert.equal(confirm.body.status, 'CONFIRMED');
  assert.deepEqual(confirm.body.seatIds, ['A1', 'A2']);
  assert.ok(confirm.body.bookingId > 0 && confirm.body.bookedAt);
  const [brows] = await db.query('SELECT * FROM bookings WHERE id=?', [confirm.body.bookingId]);
  assert.equal(brows[0].idempotency_key, `pok${tag}`);
  assert.equal(String(brows[0].amount), String((2 * PRICE_CENTS) / 100 + '.00'));
  const [srows] = await db.query('SELECT seat_id FROM booking_seats WHERE booking_id=? ORDER BY id', [confirm.body.bookingId]);
  assert.deepEqual(srows.map((x) => x.seat_id), ['A1', 'A2']);
  assert.equal(await redis.get(key(`E${tag}`, 'A1')), null);
  ok('amountCents mismatch rejected (402); valid confirm saved MySQL rows and released locks');

  const repeat = await api('post', '/confirm', 'user-1', {
    eventId: `E${tag}`, seatIds: ['A1', 'A2'], attemptToken: lock.body.attemptToken, paymentToken: goodPay,
  }, '/api/bookings');
  expect(repeat, 200, 'repeat confirm');
  assert.equal(repeat.body.bookingId, confirm.body.bookingId);
  const [dupCount] = await db.query('SELECT COUNT(*) n FROM bookings WHERE idempotency_key=?', [`pok${tag}`]);
  assert.equal(dupCount[0].n, 1);
  ok('Repeated confirmation is idempotent on both route prefixes');

  // Transaction rollback: valid Redis locks but a seat already in booking_seats
  const raceToken = randomUUID();
  const raceValue = `user-2:${raceToken}`;
  await redis.set(key(`E${tag}`, 'A1'), raceValue, 'EX', 300);
  await redis.set(key(`E${tag}`, 'NEW1'), raceValue, 'EX', 300);
  const rollback = await api('post', '/confirm', 'user-2', {
    eventId: `E${tag}`, seatIds: ['A1', 'NEW1'], attemptToken: raceToken,
    paymentToken: pay({ paymentId: `proll${tag}`, userId: 'user-2', eventId: `E${tag}`, amountCents: 2 * PRICE_CENTS }),
  });
  expect(rollback, 409, 'transaction rollback');
  assert.ok(rollback.body.unavailableSeats.includes('A1'));
  const [orphan] = await db.query('SELECT COUNT(*) n FROM bookings WHERE idempotency_key=?', [`proll${tag}`]);
  assert.equal(orphan[0].n, 0, 'booking insert must be rolled back');
  const [orphanSeat] = await db.query('SELECT COUNT(*) n FROM booking_seats WHERE seat_id=? AND event_id=?', ['NEW1', `E${tag}`]);
  assert.equal(orphanSeat[0].n, 0);
  await redis.del(key(`E${tag}`, 'A1'), key(`E${tag}`, 'NEW1'));
  ok('MySQL transaction rolled back booking + seats on unique-seat conflict');

  // Failed payment leaves locks; Redis expiry frees seats
  const lockFail = await api('post', '/lock-seat', 'user-1', { eventId: `F${tag}`, seatIds: ['F1'] });
  expect(await api('post', '/confirm', 'user-1', {
    eventId: `F${tag}`, seatIds: ['F1'], attemptToken: lockFail.body.attemptToken,
    paymentToken: pay({ paymentId: `pfail${tag}`, userId: 'user-1', eventId: `F${tag}`, amountCents: PRICE_CENTS, status: 'FAILED' }),
  }), 402, 'failed payment');
  assert.ok(await redis.get(key(`F${tag}`, 'F1')));
  const [failRows] = await db.query('SELECT COUNT(*) n FROM bookings WHERE event_id=?', [`F${tag}`]);
  assert.equal(failRows[0].n, 0);
  await api('post', '/cancel', 'user-1', { eventId: `F${tag}`, seatIds: ['F1'], attemptToken: lockFail.body.attemptToken });
  ok('Failed payment confirms nothing and preserves lock until cancellation');

  const lockExp = await api('post', '/lock-seat', 'user-1', { eventId: `EXP${tag}`, seatIds: ['P1'] });
  await redis.expire(key(`EXP${tag}`, 'P1'), 1);
  await sleep(1300);
  const expConfirm = await api('post', '/confirm', 'user-1', {
    eventId: `EXP${tag}`, seatIds: ['P1'], attemptToken: lockExp.body.attemptToken,
    paymentToken: pay({ paymentId: `pexp2${tag}`, userId: 'user-1', eventId: `EXP${tag}`, amountCents: PRICE_CENTS }),
  });
  expect(expConfirm, 409, 'expired lock');
  assert.deepEqual(expConfirm.body.unavailableSeats, ['P1']);
  assert.equal(await redis.get(key(`EXP${tag}`, 'P1')), null);
  ok('Real Redis expiry rejected confirmation (409 with unavailableSeats)');

  // Temporary lock cancellation (shared contract)
  const lockCancel = await api('post', '/lock-seat', 'user-1', { eventId: `C${tag}`, seatIds: ['C1', 'C2'] });
  expect(await api('post', '/cancel', 'user-2', {
    eventId: `C${tag}`, seatIds: ['C1', 'C2'], attemptToken: lockCancel.body.attemptToken,
  }), 403, 'other user cancels lock');
  const pendingCancel = await api('post', '/cancel', 'user-1', {
    eventId: `C${tag}`, seatIds: ['C1', 'C2'], attemptToken: lockCancel.body.attemptToken,
  });
  expect(pendingCancel, 200, 'cancel pending attempt');
  assert.equal(pendingCancel.body.released, 2);
  assert.equal(await redis.get(key(`C${tag}`, 'C1')), null);
  ok('Pending attempt cancellation preserves ownership rules');

  // Confirmed booking cancellation by bookingId
  const bid = confirm.body.bookingId;
  expect(await api('post', '/cancel', 'user-2', { bookingId: bid }), 403, 'other user cancels booking');
  expect(await api('post', '/cancel', 'user-1', { bookingId: 0 }), 400, 'invalid bookingId');
  expect(await api('post', '/cancel', 'user-1', { bookingId: 999999999 }), 404, 'missing bookingId');
  const cancelled = await api('post', '/cancel', 'user-1', { bookingId: bid });
  expect(cancelled, 200, 'cancel confirmed booking');
  assert.equal(cancelled.body.status, 'CANCELLED');
  assert.deepEqual(cancelled.body.seatIds, ['A1', 'A2']);
  const [afterCancel] = await db.query('SELECT status FROM bookings WHERE id=?', [bid]);
  const [freed] = await db.query('SELECT COUNT(*) n FROM booking_seats WHERE booking_id=?', [bid]);
  assert.equal(afterCancel[0].status, 'CANCELLED');
  assert.equal(freed[0].n, 0);
  expect(await api('post', '/cancel', 'user-1', { bookingId: bid }), 409, 'already cancelled');
  const relock = await api('post', '/lock-seat', 'user-2', { eventId: `E${tag}`, seatIds: ['A1', 'A2'] });
  expect(relock, 201, 'rebook freed seats');
  ok('Confirmed cancellation marks CANCELLED, frees booking_seats, blocks repeat and allows re-booking');

  // History contract
  const hist = await api('get', '/history?limit=50&offset=0', 'user-1');
  expect(hist, 200, 'history');
  const item = hist.body.bookings.find((b) => b.bookingId === bid);
  assert.ok(item && item.status === 'CANCELLED');
  assert.ok(item.bookedAt && Array.isArray(item.seatIds));
  assert.equal((await api('get', '/history', 'user-2')).body.bookings.some((b) => b.bookingId === bid), false);
  ok('History returns bookingId, seatIds, bookedAt and enforces per-user isolation');

  await db.end();
  redis.disconnect();
  console.log(`ALL ${passed} TESTS PASSED`);
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
