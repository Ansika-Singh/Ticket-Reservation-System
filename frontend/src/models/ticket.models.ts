export type EventCategory = 'Movies' | 'Concerts' | 'Comedy' | 'Sports';

export interface EventItem {
  id: string;
  name: string;
  description: string;
  venue: string;
  location: string;
  eventDate: string; // yyyy-MM-dd
  artistId: string;
  showTime: string; // e.g. '07:30 PM'
  category: EventCategory;
  price: number; // INR ₹
  posterUrl: string;
  seat_ids: string[];
  formatTag?: string; // e.g. 'IMAX 3D', 'ARENA LIVE', 'CLUB SPECIAL', 'STADIUM NIGHT'
  posterTheme?: 'crimson' | 'amber' | 'slate' | 'emerald';
}

export interface InternalEventSummary {
  id: string;
  name: string;
  description: string;
  venue: string;
  location: string;
  eventDate: string;
  artistId: string;
}

export interface SearchResponse {
  eventIds: string[];
  page: number;
  size: number;
  totalHits: number;
  totalPages: number;
}

export interface SearchParams {
  q?: string;
  location?: string;
  date?: string; // yyyy-MM-dd
  category?: EventCategory | 'All';
  page?: number;
  size?: number;
}

export interface SearchResultEnvelope {
  events: EventItem[];
  response: SearchResponse;
  source: 'MOCK' | 'ELASTICSEARCH' | 'GATEWAY' | 'CACHED_FALLBACK';
  offlineFallback: boolean;
  errorMessage?: string;
  validationError?: string;
}

export type SeatStatus = 'available' | 'locked' | 'booked';

export interface Seat {
  id: string; // 'A1' to 'F10'
  row: string; // 'A' to 'F'
  number: number; // 1 to 10
  status: SeatStatus;
  price: number;
  lockedByUserId?: string;
  lockExpiresAt?: number;
}

export interface BookingRecord {
  bookingId: string;
  eventId: string;
  eventName: string;
  venue: string;
  location: string;
  eventDate: string;
  showTime: string;
  seatIds: string[];
  totalAmount: number;
  status: 'CONFIRMED' | 'CANCELLED';
  bookedAt: string;
  userId?: string;
  category?: EventCategory;
  posterUrl?: string;
}

export interface LockSeatRequest {
  eventId: string;
  seatIds: string[];
  userId: string;
}

export interface LockSeatResponse {
  eventId: string;
  seatIds: string[];
  userId: string;
  expiresAt: number;
  ttlSeconds: number;
}

export interface LockSeatConflictError {
  status: 409;
  message: string;
  unavailableSeats: string[];
}

export interface ActiveSeatLock {
  eventId: string;
  eventName: string;
  venue: string;
  location: string;
  eventDate: string;
  showTime: string;
  category: EventCategory;
  posterUrl: string;
  seatIds: string[];
  unitPrice: number;
  userId: string;
  lockedAt: number;
  expiresAt: number;
}

export interface ConfirmBookingRequest {
  eventId: string;
  seatIds: string[];
  userId: string;
  paymentToken: string;
  totalAmount: number;
}

export interface ApiErrorShape {
  timestamp: string;
  status: number;
  error: string;
  message: string;
}

export interface DemoUser {
  id: string;
  name: string;
  shortLabel: string;
  email: string;
  roleLabel: string;
  mockToken: string;
}
