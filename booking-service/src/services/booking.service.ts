import { randomUUID } from 'node:crypto';
import type { ResultSetHeader } from 'mysql2';
import { pool, redis, releaseSeatLock, seatLockKey } from '../clients';
import { config } from '../config';
import { AppError } from '../http';
import { verifyPayment } from './payment.service';

interface BookingRow {
  id: number;
  user_id: string;
  event_id: string;
  amount: string;
  status: string;
  created_at: Date;
}

export interface BookingView {
  bookingId: number;
  id: number;
  eventId: string;
  seatIds: string[];
  seats: string[];
  amount: number;
  status: string;
  bookedAt: Date;
  bookingDate: Date;
}

function toBookingView(booking: BookingRow, seatIds: string[]): BookingView {
  return {
    bookingId: booking.id,
    id: booking.id,
    eventId: booking.event_id,
    seatIds,
    seats: seatIds,
    amount: Number(booking.amount),
    status: booking.status,
    bookedAt: booking.created_at,
    bookingDate: booking.created_at,
  };
}

function lockValue(userId: string, attemptToken: string): string {
  return `${userId}:${attemptToken}`;
}

function isDuplicate(error: unknown): boolean {
  return (error as { code?: string })?.code === 'ER_DUP_ENTRY';
}

export async function lockSeats(
  userId: string,
  eventId: string,
  seatIds: string[],
): Promise<{ attemptToken: string; expiresAt: string; amountCents: number }> {
  const placeholders = seatIds.map(() => '?').join(', ');
  const [rows] = await pool.execute(
    `SELECT seat_id FROM booking_seats WHERE event_id = ? AND seat_id IN (${placeholders})`,
    [eventId, ...seatIds],
  );
  const booked = (rows as { seat_id: string }[]).map((row) => row.seat_id);
  if (booked.length > 0) {
    throw new AppError(409, 'One or more seats are already booked', {
      unavailableSeats: booked,
    });
  }

  const attemptToken = randomUUID();
  const value = lockValue(userId, attemptToken);
  const created: string[] = [];
  const unavailable: string[] = [];

  try {
    for (const seatId of seatIds) {
      const result = await redis.set(
        seatLockKey(eventId, seatId),
        value,
        'EX',
        config.lockTtlSeconds,
        'NX',
      );
      if (result === 'OK') {
        created.push(seatId);
      } else {
        unavailable.push(seatId);
      }
    }
    if (unavailable.length > 0) {
      throw new AppError(409, 'One or more seats are locked by another user', {
        unavailableSeats: unavailable,
      });
    }
  } catch (err) {
    // Roll back only locks written by this attempt, and never touch another owner's lock.
    await Promise.allSettled(created.map((seatId) => releaseSeatLock(eventId, seatId, value)));
    throw err;
  }

  return {
    attemptToken,
    expiresAt: new Date(Date.now() + config.lockTtlSeconds * 1000).toISOString(),
    amountCents: seatIds.length * config.ticketPriceCents,
  };
}

async function findBookingByPaymentId(paymentId: string): Promise<BookingRow | null> {
  const [rows] = await pool.execute('SELECT * FROM bookings WHERE idempotency_key = ?', [
    paymentId,
  ]);
  return (rows as BookingRow[])[0] ?? null;
}

async function loadBooking(id: number): Promise<BookingView> {
  const [rows] = await pool.execute('SELECT * FROM bookings WHERE id = ?', [id]);
  const booking = (rows as BookingRow[])[0];
  const [seatRows] = await pool.execute(
    'SELECT seat_id FROM booking_seats WHERE booking_id = ? ORDER BY id',
    [id],
  );
  return toBookingView(
    booking,
    (seatRows as { seat_id: string }[]).map((row) => row.seat_id),
  );
}

export async function confirmBooking(
  userId: string,
  eventId: string,
  seatIds: string[],
  attemptToken: string,
  paymentToken: string,
): Promise<{ booking: BookingView; idempotent: boolean }> {
  const payment = verifyPayment(paymentToken, userId, eventId);
  const expectedAmountCents = seatIds.length * config.ticketPriceCents;
  if (payment.amountCents !== expectedAmountCents) {
    throw new AppError(402, 'Payment amount does not match seat count');
  }

  // Repeated confirmation with the same verified payment returns the original booking.
  const existing = await findBookingByPaymentId(payment.paymentId);
  if (existing) {
    if (existing.user_id !== userId) {
      throw new AppError(403, 'This booking belongs to another user');
    }
    return { booking: await loadBooking(existing.id), idempotent: true };
  }

  const value = lockValue(userId, attemptToken);
  const missingLocks: string[] = [];
  for (const seatId of seatIds) {
    const current = await redis.get(seatLockKey(eventId, seatId));
    if (!current) {
      missingLocks.push(seatId);
      continue;
    }
    if (current.slice(0, current.indexOf(':')) !== userId) {
      throw new AppError(403, 'Seat locks belong to another user');
    }
    if (current !== value) {
      throw new AppError(409, 'Invalid booking attempt token');
    }
  }
  if (missingLocks.length > 0) {
    throw new AppError(409, 'Seat locks expired. Please lock the seats again.', {
      unavailableSeats: missingLocks,
    });
  }

  const connection = await pool.getConnection();
  let bookingId = 0;
  let committed = false;
  try {
    await connection.beginTransaction();
    const amount = payment.amountCents / 100;
    const [insert] = await connection.execute(
      'INSERT INTO bookings (user_id, event_id, idempotency_key, amount, status) VALUES (?, ?, ?, ?, ?)',
      [userId, eventId, payment.paymentId, amount, 'CONFIRMED'],
    );
    bookingId = (insert as ResultSetHeader).insertId;

    const placeholders = seatIds.map(() => '(?, ?, ?)').join(', ');
    const seatParams = seatIds.flatMap((seatId) => [bookingId, eventId, seatId]);
    await connection.execute(
      `INSERT INTO booking_seats (booking_id, event_id, seat_id) VALUES ${placeholders}`,
      seatParams,
    );
    await connection.commit();
    committed = true;
  } catch (err) {
    if (!committed) {
      try {
        await connection.rollback();
      } catch {
        // The original error is the useful one for the caller.
      }
    }
    if (isDuplicate(err)) {
      const raced = await findBookingByPaymentId(payment.paymentId);
      if (raced) {
        if (raced.user_id !== userId) {
          throw new AppError(403, 'This booking belongs to another user');
        }
        return { booking: await loadBooking(raced.id), idempotent: true };
      }
      const seatPlaceholders = seatIds.map(() => '?').join(', ');
      const [taken] = await pool.execute(
        `SELECT seat_id FROM booking_seats WHERE event_id = ? AND seat_id IN (${seatPlaceholders})`,
        [eventId, ...seatIds],
      );
      throw new AppError(409, 'One or more seats are already booked', {
        unavailableSeats: (taken as { seat_id: string }[]).map((row) => row.seat_id),
      });
    }
    throw err;
  } finally {
    connection.release();
  }

  // Only now, after the database commit, are the locks safe to release.
  await Promise.allSettled(seatIds.map((seatId) => releaseSeatLock(eventId, seatId, value)));
  return { booking: await loadBooking(bookingId), idempotent: false };
}

export async function cancelBooking(
  userId: string,
  eventId: string,
  seatIds: string[],
  attemptToken: string,
): Promise<{ released: number }> {
  const value = lockValue(userId, attemptToken);
  let released = 0;

  for (const seatId of seatIds) {
    const current = await redis.get(seatLockKey(eventId, seatId));
    if (!current) continue;
    if (current.slice(0, current.indexOf(':')) !== userId) {
      throw new AppError(403, 'Cannot cancel another user\'s booking');
    }
    if (current === value) {
      released += await releaseSeatLock(eventId, seatId, value);
    }
  }

  if (released === 0) {
    throw new AppError(404, 'No matching pending booking attempt found');
  }
  return { released };
}

export async function cancelConfirmedBooking(
  userId: string,
  bookingId: number,
): Promise<BookingView> {
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT * FROM bookings WHERE id = ? FOR UPDATE',
      [bookingId],
    );
    const booking = (rows as BookingRow[])[0];
    if (!booking) {
      throw new AppError(404, 'Booking not found');
    }
    if (booking.user_id !== userId) {
      throw new AppError(403, 'Cannot cancel another user\'s booking');
    }
    if (booking.status === 'CANCELLED') {
      throw new AppError(409, 'Booking is already cancelled');
    }

    const [seatRows] = await connection.execute(
      'SELECT seat_id FROM booking_seats WHERE booking_id = ? ORDER BY id',
      [bookingId],
    );
    const seatIds = (seatRows as { seat_id: string }[]).map((row) => row.seat_id);

    // Deleting seat rows frees the unique (event_id, seat_id) slots for re-booking.
    await connection.execute('DELETE FROM booking_seats WHERE booking_id = ?', [bookingId]);
    await connection.execute("UPDATE bookings SET status = 'CANCELLED' WHERE id = ?", [bookingId]);
    await connection.commit();
    committed = true;

    return toBookingView({ ...booking, status: 'CANCELLED' }, seatIds);
  } catch (err) {
    if (!committed) {
      try {
        await connection.rollback();
      } catch {
        // Preserve the original error for the caller.
      }
    }
    throw err;
  } finally {
    connection.release();
  }
}

export async function getHistory(
  userId: string,
  limit: number,
  offset: number,
): Promise<BookingView[]> {
  const [rows] = await pool.query(
    `SELECT id, user_id, event_id, amount, status, created_at
       FROM bookings WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [userId, limit, offset],
  );
  const bookings = rows as BookingRow[];
  if (bookings.length === 0) return [];

  const ids = bookings.map((booking) => booking.id);
  const placeholders = ids.map(() => '?').join(', ');
  const [seatRows] = await pool.execute(
    `SELECT booking_id, seat_id FROM booking_seats WHERE booking_id IN (${placeholders}) ORDER BY id`,
    ids,
  );

  const seatsByBooking = new Map<number, string[]>();
  for (const row of seatRows as { booking_id: number; seat_id: string }[]) {
    const seats = seatsByBooking.get(row.booking_id) ?? [];
    seats.push(row.seat_id);
    seatsByBooking.set(row.booking_id, seats);
  }

  return bookings.map((booking) =>
    toBookingView(booking, seatsByBooking.get(booking.id) ?? []),
  );
}
