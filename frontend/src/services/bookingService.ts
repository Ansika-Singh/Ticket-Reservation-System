import { ApiMode, environment } from '../environments/environment';
import { authFetchJson, HttpApiError } from '../interceptors/authHttpClient';
import {
  ActiveSeatLock,
  BookingRecord,
  ConfirmBookingRequest,
  EventItem,
  LockSeatConflictError,
  LockSeatRequest,
  LockSeatResponse,
  Seat,
} from '../models/ticket.models';
import { BASELINE_BOOKED_SEATS, SEAT_ROWS, SEATS_PER_ROW } from './mockCatalog';

const LOCKS_STORAGE_KEY = 'bookhub_redis_locks_v1';
const BOOKINGS_STORAGE_KEY = 'bookhub_bookings_v1';
const ACTIVE_SESSION_LOCK_KEY = 'bookhub_active_checkout_lock_v1';

interface StoredSeatLock {
  eventId: string;
  seatId: string;
  userId: string;
  expiresAt: number;
}

function readStoredLocks(): StoredSeatLock[] {
  try {
    const raw = localStorage.getItem(LOCKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredSeatLock[];
    const now = Date.now();
    // Auto-purge expired 300-second Redis TTL locks on every read
    const valid = parsed.filter((l) => l.expiresAt > now);
    if (valid.length !== parsed.length) {
      localStorage.setItem(LOCKS_STORAGE_KEY, JSON.stringify(valid));
    }
    return valid;
  } catch {
    return [];
  }
}

function writeStoredLocks(locks: StoredSeatLock[]): void {
  try {
    localStorage.setItem(LOCKS_STORAGE_KEY, JSON.stringify(locks));
  } catch {
    // Ignore storage write errors
  }
}

function readStoredBookings(): BookingRecord[] {
  try {
    const raw = localStorage.getItem(BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as BookingRecord[];
  } catch {
    return [];
  }
}

function writeStoredBookings(bookings: BookingRecord[]): void {
  try {
    localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(bookings));
  } catch {
    // Ignore storage write errors
  }
}

export function isLockConflictError(err: unknown): err is LockSeatConflictError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as { status: unknown }).status === 409 &&
    'unavailableSeats' in err
  );
}

export const BookingService = {
  /**
   * Builds the full 6x10 seat grid (A1–F10) combining baseline booked inventory,
   * confirmed user bookings, and live unexpired 300-second seat locks.
   */
  getSeatMap(event: EventItem): Seat[] {
    const locks = readStoredLocks().filter((l) => l.eventId === event.id);
    const confirmedBookings = readStoredBookings().filter(
      (b) => b.eventId === event.id && b.status === 'CONFIRMED'
    );

    const bookedSet = new Set<string>(BASELINE_BOOKED_SEATS[event.id] || []);
    for (const booking of confirmedBookings) {
      booking.seatIds.forEach((s) => bookedSet.add(s));
    }

    const lockMap = new Map<string, StoredSeatLock>();
    for (const lock of locks) {
      lockMap.set(lock.seatId, lock);
    }

    const seats: Seat[] = [];
    for (const row of SEAT_ROWS) {
      for (let num = 1; num <= SEATS_PER_ROW; num++) {
        const id = `${row}${num}`;
        const activeLock = lockMap.get(id);

        if (bookedSet.has(id)) {
          seats.push({ id, row, number: num, status: 'booked', price: event.price });
        } else if (activeLock) {
          seats.push({
            id,
            row,
            number: num,
            status: 'locked',
            price: event.price,
            lockedByUserId: activeLock.userId,
            lockExpiresAt: activeLock.expiresAt,
          });
        } else {
          seats.push({ id, row, number: num, status: 'available', price: event.price });
        }
      }
    }
    return seats;
  },

  /**
   * POST /bookings/lock-seat
   * Locks requested seats for 300 seconds (5 minutes).
   * Throws structured 409 Conflict with `unavailableSeats` if any seat is booked
   * or currently locked by a different user.
   */
  async lockSeats(
    req: LockSeatRequest,
    event: EventItem,
    apiMode: ApiMode = environment.apiMode
  ): Promise<LockSeatResponse> {
    if (apiMode === 'LIVE_GATEWAY') {
      try {
        return await authFetchJson<LockSeatResponse>(`${environment.gatewayUrl}/bookings/lock-seat`, {
          method: 'POST',
          body: JSON.stringify(req),
          attachAuthHeader: true,
        });
      } catch (err) {
        if (err instanceof HttpApiError && err.status === 409) {
          const conflict: LockSeatConflictError = {
            status: 409,
            message: err.body?.message || 'Seat already taken',
            unavailableSeats: err.body?.unavailableSeats || req.seatIds,
          };
          throw conflict;
        }
        // Fallback to local engine if placeholder gateway is unreachable during demos
      }
    }

    const currentLocks = readStoredLocks();
    const confirmedBookings = readStoredBookings().filter(
      (b) => b.eventId === req.eventId && b.status === 'CONFIRMED'
    );

    const bookedSet = new Set<string>(BASELINE_BOOKED_SEATS[req.eventId] || []);
    confirmedBookings.forEach((b) => b.seatIds.forEach((s) => bookedSet.add(s)));

    const unavailableSeats: string[] = [];

    for (const seatId of req.seatIds) {
      if (bookedSet.has(seatId)) {
        unavailableSeats.push(seatId);
        continue;
      }
      const existingLock = currentLocks.find(
        (l) => l.eventId === req.eventId && l.seatId === seatId && l.userId !== req.userId
      );
      if (existingLock) {
        unavailableSeats.push(seatId);
      }
    }

    if (unavailableSeats.length > 0) {
      const conflict: LockSeatConflictError = {
        status: 409,
        message: `Seat${unavailableSeats.length > 1 ? 's' : ''} already taken: ${unavailableSeats.join(', ')}`,
        unavailableSeats,
      };
      throw conflict;
    }

    const now = Date.now();
    const ttlSeconds = environment.lockDurationSeconds;
    const expiresAt = now + ttlSeconds * 1000;

    // Replace any previous unconfirmed lock by this user on the same event
    const retainedLocks = currentLocks.filter(
      (l) => !(l.eventId === req.eventId && l.userId === req.userId)
    );

    const nextLocks: StoredSeatLock[] = [
      ...retainedLocks,
      ...req.seatIds.map((seatId) => ({
        eventId: req.eventId,
        seatId,
        userId: req.userId,
        expiresAt,
      })),
    ];

    writeStoredLocks(nextLocks);

    const activeLock: ActiveSeatLock = {
      eventId: event.id,
      eventName: event.name,
      venue: event.venue,
      location: event.location,
      eventDate: event.eventDate,
      showTime: event.showTime,
      category: event.category,
      posterUrl: event.posterUrl,
      seatIds: [...req.seatIds],
      unitPrice: event.price,
      userId: req.userId,
      lockedAt: now,
      expiresAt,
    };
    this.saveActiveCheckoutLock(activeLock);

    return {
      eventId: req.eventId,
      seatIds: req.seatIds,
      userId: req.userId,
      expiresAt,
      ttlSeconds,
    };
  },

  releaseLock(eventId: string, seatIds: string[], userId: string): void {
    const currentLocks = readStoredLocks();
    const seatSet = new Set(seatIds);
    const nextLocks = currentLocks.filter(
      (l) => !(l.eventId === eventId && l.userId === userId && seatSet.has(l.seatId))
    );
    writeStoredLocks(nextLocks);

    const active = this.getActiveCheckoutLock(userId);
    if (active && active.eventId === eventId) {
      this.clearActiveCheckoutLock(userId);
    }
  },

  /**
   * POST /bookings/confirm
   * Commits booking and deletes the Redis/local lock.
   */
  async confirmBooking(
    req: ConfirmBookingRequest,
    eventMeta: Pick<
      ActiveSeatLock,
      'eventName' | 'venue' | 'location' | 'eventDate' | 'showTime' | 'category' | 'posterUrl'
    >,
    apiMode: ApiMode = environment.apiMode
  ): Promise<BookingRecord> {
    if (apiMode === 'LIVE_GATEWAY') {
      try {
        return await authFetchJson<BookingRecord>(`${environment.gatewayUrl}/bookings/confirm`, {
          method: 'POST',
          body: JSON.stringify(req),
          attachAuthHeader: true,
        });
      } catch {
        // Fallback to local commit if gateway placeholder is offline
      }
    }

    // Verify seats aren't booked by someone else
    const bookings = readStoredBookings();
    const bookedAlready = new Set<string>(BASELINE_BOOKED_SEATS[req.eventId] || []);
    bookings
      .filter((b) => b.eventId === req.eventId && b.status === 'CONFIRMED')
      .forEach((b) => b.seatIds.forEach((s) => bookedAlready.add(s)));

    const conflictSeats = req.seatIds.filter((s) => bookedAlready.has(s));
    if (conflictSeats.length > 0) {
      const conflict: LockSeatConflictError = {
        status: 409,
        message: `Seat already taken: ${conflictSeats.join(', ')}`,
        unavailableSeats: conflictSeats,
      };
      throw conflict;
    }

    const bookingId = `BH-${Date.now().toString(36).toUpperCase().slice(-5)}-${Math.random()
      .toString(36)
      .toUpperCase()
      .slice(2, 5)}`;

    const record: BookingRecord = {
      bookingId,
      eventId: req.eventId,
      eventName: eventMeta.eventName,
      venue: eventMeta.venue,
      location: eventMeta.location,
      eventDate: eventMeta.eventDate,
      showTime: eventMeta.showTime,
      seatIds: [...req.seatIds],
      totalAmount: req.totalAmount,
      status: 'CONFIRMED',
      bookedAt: new Date().toISOString(),
      userId: req.userId,
      category: eventMeta.category,
      posterUrl: eventMeta.posterUrl,
    };

    writeStoredBookings([record, ...bookings]);

    // Delete Redis/local lock for these seats
    this.releaseLock(req.eventId, req.seatIds, req.userId);

    return record;
  },

  /**
   * POST /bookings/cancel
   * Marks booking CANCELLED and immediately frees its seats back to 'available'.
   */
  async cancelBooking(bookingId: string, apiMode: ApiMode = environment.apiMode): Promise<BookingRecord | null> {
    if (apiMode === 'LIVE_GATEWAY') {
      try {
        await authFetchJson(`${environment.gatewayUrl}/bookings/cancel`, {
          method: 'POST',
          body: JSON.stringify({ bookingId }),
          attachAuthHeader: true,
        });
      } catch {
        // Fallback to local state update
      }
    }

    const bookings = readStoredBookings();
    let updated: BookingRecord | null = null;
    const next = bookings.map((b) => {
      if (b.bookingId === bookingId) {
        updated = { ...b, status: 'CANCELLED' };
        return updated;
      }
      return b;
    });
    writeStoredBookings(next);
    return updated;
  },

  /**
   * GET /bookings/history?userId=<uid>
   */
  async getBookingHistory(userId: string, apiMode: ApiMode = environment.apiMode): Promise<BookingRecord[]> {
    if (apiMode === 'LIVE_GATEWAY') {
      try {
        return await authFetchJson<BookingRecord[]>(
          `${environment.gatewayUrl}/bookings/history?userId=${encodeURIComponent(userId)}`,
          { attachAuthHeader: true }
        );
      } catch {
        // Fallback to local history
      }
    }

    return readStoredBookings().filter((b) => b.userId === userId);
  },

  getBookingById(bookingId: string): BookingRecord | null {
    return readStoredBookings().find((b) => b.bookingId === bookingId) || null;
  },

  // Active checkout session lock stored per user so switching User 1 <-> User 2 keeps each user's state clean
  saveActiveCheckoutLock(lock: ActiveSeatLock): void {
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_LOCK_KEY);
      const map: Record<string, ActiveSeatLock> = raw ? JSON.parse(raw) : {};
      map[lock.userId] = lock;
      localStorage.setItem(ACTIVE_SESSION_LOCK_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage error
    }
  },

  getActiveCheckoutLock(userId: string): ActiveSeatLock | null {
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_LOCK_KEY);
      if (!raw) return null;
      const map: Record<string, ActiveSeatLock> = JSON.parse(raw);
      const lock = map[userId];
      if (!lock) return null;
      if (lock.expiresAt <= Date.now()) {
        this.releaseLock(lock.eventId, lock.seatIds, userId);
        return null;
      }
      return lock;
    } catch {
      return null;
    }
  },

  clearActiveCheckoutLock(userId: string): void {
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_LOCK_KEY);
      if (!raw) return;
      const map: Record<string, ActiveSeatLock> = JSON.parse(raw);
      delete map[userId];
      localStorage.setItem(ACTIVE_SESSION_LOCK_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage error
    }
  },

  /**
   * Returns all currently active locks across all users for an event (useful for demo conflict hints).
   */
  getOtherUsersLockedSeats(eventId: string, currentUserId: string): { seatId: string; userId: string }[] {
    return readStoredLocks()
      .filter((l) => l.eventId === eventId && l.userId !== currentUserId)
      .map((l) => ({ seatId: l.seatId, userId: l.userId }));
  },

  /**
   * Computes live available seat count and fill percentage for event cards & search list rows.
   */
  getEventAvailability(eventId: string): {
    availableCount: number;
    totalCount: number;
    occupiedPercent: number;
  } {
    const totalCount = SEAT_ROWS.length * SEATS_PER_ROW;
    const occupied = new Set<string>(BASELINE_BOOKED_SEATS[eventId] || []);

    readStoredBookings()
      .filter((b) => b.eventId === eventId && b.status === 'CONFIRMED')
      .forEach((b) => b.seatIds.forEach((s) => occupied.add(s)));

    readStoredLocks()
      .filter((l) => l.eventId === eventId)
      .forEach((l) => occupied.add(l.seatId));

    const occupiedCount = Math.min(totalCount, occupied.size);
    const availableCount = Math.max(0, totalCount - occupiedCount);
    const occupiedPercent = Math.round((occupiedCount / totalCount) * 100);

    return { availableCount, totalCount, occupiedPercent };
  },
};
