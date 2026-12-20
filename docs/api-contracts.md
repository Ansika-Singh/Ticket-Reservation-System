# Ticket Reservation System — API Contracts

> **Status:** Draft for Team Sign-Off (Roles 1–5)  
> **Source of Truth:** Standardized on the routes and TypeScript models already implemented in `frontend/src/services/eventService.ts`, `frontend/src/services/bookingService.ts`, and `frontend/src/models/ticket.models.ts`.

---

## 1. Base URLs, Modes & Authentication

The frontend (`frontend/src/environments/environment.ts` and `frontend/src/interceptors/authHttpClient.ts`) supports three runtime modes:

| Mode | Base URL | Auth Header Attached | Purpose |
| :--- | :--- | :--- | :--- |
| `LIVE_GATEWAY` | `https://api-gateway-placeholder.uc.gateway.dev` *(replaced by Role 1's live Gateway URL)* | Yes (`Authorization: Bearer <FIREBASE_ID_TOKEN>`) | Integrated Cloud API Gateway flow |
| `LOCAL_SEARCH` | `http://localhost:8081` | No | Direct local Spring Boot Search Service testing |
| `MOCK` | In-browser local catalog & `localStorage` lock simulator | No | Offline frontend / demo development |

### Common Request Headers

```http
Accept: application/json
Content-Type: application/json
Authorization: Bearer <FIREBASE_ID_TOKEN>
```

- `Authorization` is required on all authenticated routes when calling through the API Gateway (`LIVE_GATEWAY` mode).
- `Content-Type: application/json` is sent on all `POST` requests with a JSON body.

---

## 2. Standard Error Contract & Status Codes

### Standard Error Body (`ApiErrorShape`)

Matches `ApiErrorShape` in `ticket.models.ts` and `ApiError` in the Search Service:

```json
{
  "timestamp": "2026-12-19T18:00:00.000Z",
  "status": 400,
  "error": "Bad Request",
  "message": "Invalid date format. Please use yyyy-MM-dd."
}
```

### Seat Lock Conflict Body (`LockSeatConflictError`)

Returned with HTTP `409 Conflict` when one or more requested seats are already booked or locked in Redis (`seat:<EVENT_ID>:<SEAT_ID>`):

```json
{
  "status": 409,
  "message": "Seats already taken: A1, A2",
  "unavailableSeats": ["A1", "A2"]
}
```

### Common HTTP Status Codes

| Status | Meaning | Expected Handling |
| :--- | :--- | :--- |
| `200 OK` | Request succeeded | Parse JSON response payload |
| `400 Bad Request` | Invalid query params, date format, or request body | Display validation error (`ApiErrorShape.message`) |
| `401 Unauthorized` | Missing, expired, or invalid Firebase Auth Bearer token | Prompt user to sign in again |
| `402 Payment Required` | Optional status for invalid/declined Google Pay test token *(see Section 7)* | Preserve seat lock timer and allow retry |
| `404 Not Found` | Event ID or Booking ID does not exist | Show not-found state |
| `409 Conflict` | Seat(s) already locked or booked (`unavailableSeats`) | Highlight conflicting seats and prompt re-selection |
| `429 Too Many Requests` | API Gateway rate limit exceeded | Back off / show rate-limit toast |
| `503 Service Unavailable` | Downstream search engine or service unreachable | Search gracefully falls back to cached events |

---

## 3. Endpoint Summary

| Service (Owner) | Method & Path | Auth (Gateway) | Summary |
| :--- | :--- | :--- | :--- |
| Search Service (Role 3) | `GET /v1/search` | Bearer *(optional in local mode)* | Paginated full-text/fuzzy search returning ordered `eventIds` |
| Event Service (Role 3) | `GET /events/:id` | Bearer *(optional in local mode)* | Fetch full event metadata & seat list by ID |
| Search Service Internal (Role 3) | `GET /internal/v1/events` | Internal / Local only | Fallback event summary hydration in `LOCAL_SEARCH` mode |
| Booking Service (Role 4) | `POST /bookings/lock-seat` | Required (`Bearer`) | Atomically lock selected seats for 300s (`5 min` TTL) |
| Booking Service (Role 4) | `POST /bookings/confirm` | Required (`Bearer`) | Validate payment token, persist booking, and release locks |
| Booking Service (Role 4) | `POST /bookings/cancel` | Required (`Bearer`) | Mark booking `CANCELLED` and release seats immediately |
| Booking Service (Role 4) | `GET /bookings/history` | Required (`Bearer`) | Retrieve booking records for a user |

---

## 4. Event & Search Service Contracts (Role 3)

### 4.1 Search Events — `GET /v1/search`

Searches indexed events and returns matching `eventIds` ordered by relevance. The frontend preserves this exact order while hydrating each ID in parallel via `GET /events/:id`.

**Query Parameters (`SearchParams`)**

| Param | Type | Required | Default | Constraints / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `q` | `string` | No | — | Free-text / typo-tolerant query (trimmed before sending) |
| `location` | `string` | No | — | City filter (omitted when `"All Cities"`) |
| `date` | `string` | No | — | Strict `yyyy-MM-dd` ISO date; invalid format returns `400` |
| `page` | `integer` | No | `0` | Zero-based page index (`>= 0`) |
| `size` | `integer` | No | `10` | Page size (`1..50`) |

> **Note:** `category` (`'Movies' | 'Concerts' | 'Comedy' | 'Sports'`) is currently applied client-side after hydration in `eventService.ts`.

**Example Request**

```http
GET /v1/search?q=arijit&location=Bengaluru&date=2026-12-22&page=0&size=10
Accept: application/json
Authorization: Bearer <FIREBASE_ID_TOKEN>
```

**Response — `200 OK` (`SearchResponse`)**

```json
{
  "eventIds": ["evt-002", "evt-005"],
  "page": 0,
  "size": 10,
  "totalHits": 2,
  "totalPages": 1
}
```

**Error Responses**
- `400 Bad Request` (`ApiErrorShape`) — Malformed `date`, `page < 0`, or `size` outside `1..50`.
- `503 Service Unavailable` (`ApiErrorShape`) — Elasticsearch or Search Service unavailable.

---

### 4.2 Get Event Details — `GET /events/:id`

Returns full event metadata and seat inventory for a single event.

**Path Parameters**
- `id` (`string`, required) — URL-encoded event identifier.

**Example Request**

```http
GET /events/evt-001
Accept: application/json
Authorization: Bearer <FIREBASE_ID_TOKEN>
```

**Response — `200 OK` (`EventItem`)**

```json
{
  "id": "evt-001",
  "name": "Dune: Part Three — IMAX Experience",
  "description": "Experience the epic conclusion in IMAX 3D.",
  "venue": "PVR ICON, Phoenix Palladium",
  "location": "Mumbai",
  "eventDate": "2026-12-22",
  "artistId": "artist-villeneuve",
  "showTime": "07:30 PM",
  "category": "Movies",
  "price": 500,
  "posterUrl": "https://example.com/posters/dune-part-three.jpg",
  "seat_ids": ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10"],
  "formatTag": "IMAX 3D",
  "posterTheme": "amber"
}
```

**Field Reference (`EventItem`)**

| Field | Type | Required | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Yes | Unique event ID |
| `name` | `string` | Yes | Event or movie title |
| `description` | `string` | Yes | Summary text |
| `venue` | `string` | Yes | Venue name |
| `location` | `string` | Yes | City name |
| `eventDate` | `string` | Yes | `yyyy-MM-dd` |
| `artistId` | `string` | Yes | Artist / organizer identifier |
| `showTime` | `string` | Yes | Display time (e.g. `"07:30 PM"`) |
| `category` | `'Movies' \| 'Concerts' \| 'Comedy' \| 'Sports'` | Yes | Event category |
| `price` | `number` | Yes | Unit ticket price in INR (`₹`) |
| `posterUrl` | `string` | Yes | Poster image URL |
| `seat_ids` | `string[]` | Yes | Configured seat IDs (`A1`–`F10` default if omitted) |
| `formatTag` | `string` | No | Optional badge (e.g. `"IMAX 3D"`, `"ARENA LIVE"`) |
| `posterTheme` | `'crimson' \| 'amber' \| 'slate' \| 'emerald'` | No | Optional UI fallback theme |

**Error Responses**
- `401 Unauthorized` — Invalid or missing Bearer token (Gateway).
- `404 Not Found` (`ApiErrorShape`) — Event ID does not exist.
- `503 Service Unavailable` (`ApiErrorShape`) — Downstream Event Service unavailable.

---

### 4.3 Internal Search Hydration Fallback — `GET /internal/v1/events` *(Local Dev Only)*

Used by `eventService.ts` exclusively in `LOCAL_SEARCH` mode (`?page=0&size=50`) when `GET /events/:id` is not running alongside the Search Service. Not exposed publicly through the API Gateway.

**Response — `200 OK` (`InternalEventSummary[]`)**

```json
[
  {
    "id": "evt-001",
    "name": "Dune: Part Three — IMAX Experience",
    "description": "Experience the epic conclusion in IMAX 3D.",
    "venue": "PVR ICON, Phoenix Palladium",
    "location": "Mumbai",
    "eventDate": "2026-12-22",
    "artistId": "artist-villeneuve"
  }
]
```

*(The frontend also tolerates wrapped shapes `{ "content": [...] }` or `{ "events": [...] }`.)*

---

## 5. Booking & Payment Service Contracts (Role 4 + Role 5)

### 5.1 Lock Seats — `POST /bookings/lock-seat`

Acquires a 5-minute (`300` seconds) temporary lock in Redis (`SET seat:<EVENT_ID>:<SEAT_ID> <userId> EX 300 NX`) for all requested seats. Maximum `6` seats per transaction (`environment.maxSeatsPerTransaction`).

**Request Body (`LockSeatRequest`)**

```json
{
  "eventId": "evt-001",
  "seatIds": ["A1", "A2"],
  "userId": "user-1"
}
```

**Response — `200 OK` (`LockSeatResponse`)**

```json
{
  "eventId": "evt-001",
  "seatIds": ["A1", "A2"],
  "userId": "user-1",
  "expiresAt": 1797703500000,
  "ttlSeconds": 300
}
```

- `expiresAt`: Unix epoch timestamp in **milliseconds** when the lock expires.
- `ttlSeconds`: Lock TTL in seconds (`300`).

**Error Responses**
- `409 Conflict` (`LockSeatConflictError`) — One or more seats are already booked or locked by another user; response includes `unavailableSeats: string[]`.
- `400 Bad Request` — Empty `seatIds`, more than 6 seats, or invalid fields.
- `401 Unauthorized` — Missing or invalid Firebase Bearer token.
- `429 Too Many Requests` — Rate limit exceeded.

---

### 5.2 Confirm Booking — `POST /bookings/confirm`

Finalizes a locked reservation after Google Pay (`TEST` mode) emits a payment token. The Booking Service verifies the seat lock and token, writes the booking + `booking_seats` atomically in MySQL, and deletes the Redis lock keys.

**Request Body (`ConfirmBookingRequest`)**

```json
{
  "eventId": "evt-001",
  "seatIds": ["A1", "A2"],
  "userId": "user-1",
  "paymentToken": "gpay_test_tok_m4x9a_k2p8q1",
  "totalAmount": 1080
}
```

- `paymentToken`: Non-empty token string returned by `GooglePaySlot`'s `onPaymentSuccess(paymentToken)` callback.
- `totalAmount`: Final payable total in INR (`baseFare + Math.round(baseFare * 0.08)` convenience fee).

**Response — `200 OK` (`BookingRecord`)**

```json
{
  "bookingId": "BH-K9M2X-A4F",
  "eventId": "evt-001",
  "eventName": "Dune: Part Three — IMAX Experience",
  "venue": "PVR ICON, Phoenix Palladium",
  "location": "Mumbai",
  "eventDate": "2026-12-22",
  "showTime": "07:30 PM",
  "seatIds": ["A1", "A2"],
  "totalAmount": 1080,
  "status": "CONFIRMED",
  "bookedAt": "2026-12-19T18:00:00.000Z",
  "userId": "user-1",
  "category": "Movies",
  "posterUrl": "https://example.com/posters/dune-part-three.jpg"
}
```

**Field Reference (`BookingRecord`)**

| Field | Type | Required | Notes |
| :--- | :--- | :--- | :--- |
| `bookingId` | `string` | Yes | Unique booking reference |
| `eventId` | `string` | Yes | Event identifier |
| `eventName` | `string` | Yes | Event title snapshot |
| `venue` | `string` | Yes | Venue snapshot |
| `location` | `string` | Yes | City snapshot |
| `eventDate` | `string` | Yes | `yyyy-MM-dd` |
| `showTime` | `string` | Yes | Show time snapshot |
| `seatIds` | `string[]` | Yes | Confirmed seat IDs |
| `totalAmount` | `number` | Yes | Total paid amount in INR |
| `status` | `'CONFIRMED' \| 'CANCELLED'` | Yes | Booking status |
| `bookedAt` | `string` | Yes | ISO-8601 UTC timestamp |
| `userId` | `string` | No | Owner user ID |
| `category` | `EventCategory` | No | Optional event category for UI cards |
| `posterUrl` | `string` | No | Optional poster URL for UI cards |

**Error Responses**
- `400 Bad Request` / `402 Payment Required` — Missing, malformed, or declined `paymentToken`.
- `401 Unauthorized` — Missing or invalid Firebase Bearer token.
- `409 Conflict` (`LockSeatConflictError`) — Seat lock expired or seats already booked (`unavailableSeats`).
- `429 Too Many Requests` — Rate limit exceeded.

---

### 5.3 Cancel Booking — `POST /bookings/cancel`

Marks an existing booking as `CANCELLED` and releases its seats immediately back to `available`.

**Request Body**

```json
{
  "bookingId": "BH-K9M2X-A4F"
}
```

**Response — `200 OK` (`BookingRecord`)**

```json
{
  "bookingId": "BH-K9M2X-A4F",
  "eventId": "evt-001",
  "eventName": "Dune: Part Three — IMAX Experience",
  "venue": "PVR ICON, Phoenix Palladium",
  "location": "Mumbai",
  "eventDate": "2026-12-22",
  "showTime": "07:30 PM",
  "seatIds": ["A1", "A2"],
  "totalAmount": 1080,
  "status": "CANCELLED",
  "bookedAt": "2026-12-19T18:00:00.000Z",
  "userId": "user-1",
  "category": "Movies",
  "posterUrl": "https://example.com/posters/dune-part-three.jpg"
}
```

**Error Responses**
- `401 Unauthorized` — Missing or invalid Firebase Bearer token.
- `404 Not Found` (`ApiErrorShape`) — Booking ID not found.
- `409 Conflict` (`ApiErrorShape`) — Booking already cancelled.
- `429 Too Many Requests` — Rate limit exceeded.

---

### 5.4 Get Booking History — `GET /bookings/history`

Returns all bookings (confirmed and cancelled) for the requested user, newest first.

**Query Parameters**
- `userId` (`string`, required in current frontend client) — URL-encoded user ID.

**Example Request**

```http
GET /bookings/history?userId=user-1
Accept: application/json
Authorization: Bearer <FIREBASE_ID_TOKEN>
```

**Response — `200 OK` (`BookingRecord[]`)**

```json
[
  {
    "bookingId": "BH-K9M2X-A4F",
    "eventId": "evt-001",
    "eventName": "Dune: Part Three — IMAX Experience",
    "venue": "PVR ICON, Phoenix Palladium",
    "location": "Mumbai",
    "eventDate": "2026-12-22",
    "showTime": "07:30 PM",
    "seatIds": ["A1", "A2"],
    "totalAmount": 1080,
    "status": "CONFIRMED",
    "bookedAt": "2026-12-19T18:00:00.000Z",
    "userId": "user-1",
    "category": "Movies",
    "posterUrl": "https://example.com/posters/dune-part-three.jpg"
  }
]
```

**Error Responses**
- `401 Unauthorized` — Missing or invalid Firebase Bearer token.
- `429 Too Many Requests` — Rate limit exceeded.
- `503 Service Unavailable` — Booking Service unavailable.

---

## 6. Frontend Payment Integration Boundary (`GooglePaySlot.tsx`)

Role 5 owns the Google Pay (`TEST` mode) implementation inside `frontend/src/components/GooglePaySlot.tsx`, preserving the existing prop contract consumed by `frontend/src/pages/CheckoutPage.tsx`:

```ts
export interface GooglePaySlotProps {
  amount: number;
  disabled?: boolean;
  onPaymentSuccess: (paymentToken: string) => void;
  onPaymentFailed: (errorMessage: string) => void;
}
```

- On `onPaymentSuccess(paymentToken)`, `CheckoutPage` immediately invokes `POST /bookings/confirm` with `{ eventId, seatIds, userId, paymentToken, totalAmount }`.
- On `onPaymentFailed(errorMessage)` (or user sheet dismissal), the active 5-minute seat lock is **preserved** so the user can retry before the countdown hits `00:00`.

---

## 7. Backend Alignment Notes (For Roles 1–4 Sign-Off)

Please review and sign off on these open alignment points before Week 3 integration:

1. **Optional Payment Metadata Fields (Role 4 & Role 5):**
   - `ConfirmBookingRequest` currently sends `{ eventId, seatIds, userId, paymentToken, totalAmount }` and `BookingRecord` returns `status: "CONFIRMED" | "CANCELLED"`.
   - If the Booking Service / MySQL `bookings` table needs explicit payment metadata, we can add backward-compatible optional fields:
     - Request (optional): `provider?: "GOOGLE_PAY_TEST"`, `currency?: "INR"`
     - Response (optional): `paymentStatus?: "PAID" | "FAILED" | "REFUNDED"`
   - Confirm preferred HTTP status code for invalid/declined `paymentToken`: `400 Bad Request` vs. `402 Payment Required`.

2. **Authenticated `userId` Handling (Role 1 & Role 4):**
   - The frontend currently passes `userId` in `POST /bookings/lock-seat`, `POST /bookings/confirm`, and `GET /bookings/history?userId=<uid>`.
   - Confirm whether the API Gateway / Booking Service will derive the authoritative user ID from the verified Firebase JWT `sub`/`uid` claim (and either ignore or assert equality against the request `userId`).

3. **Event Service Route & Schema Alignment (Role 1 & Role 3):**
   - The frontend expects `GET /events/:id` returning `EventItem` (`seat_ids`, `price`, `showTime`, `category`, `posterUrl`), while the prototype Spring Boot `EventController` under `testing_repo-main` currently maps `/eventService/{id}` with `UUID id` and field name `seats` (instead of `seat_ids`).
   - Confirm API Gateway route mapping to `/events/:id` and align `seat_ids` vs. `seats` (plus whether `category` filtering remains client-side or is added to `GET /v1/search`).

4. **Root `README.md` Tech-Stack Mismatch (Roles 1–4):**
   - Root `README.md` currently lists the frontend as **Angular** (and backend services as Node.js TypeScript + Firestore/Pub/Sub), whereas the implemented `frontend/` is **React 19 + Vite + TypeScript + Tailwind** (and the `testing_repo-main` prototype uses Spring Boot + Cassandra + Debezium/Kafka/Logstash + Elasticsearch).
   - Once Roles 1–4 confirm the final production stack for each service, Role 5 will update `README.md` in a dedicated PR (untouched on this branch).
