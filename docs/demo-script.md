# 3-Minute GDG Showcase Demo Script

> **Total Runtime:** `3:00` (`180 seconds`)  
> **Presenter Setup:** 2 browser windows/tabs (or User 1 / User 2 switcher in navbar) + 1 terminal ready for the rate-limit and CDC commands.

---

## Pre-Demo Checklist (T-5 Minutes)

- [ ] Frontend open at live URL (or `http://localhost:3000`) signed in as **User 1** (Tab A) and **User 2** (Tab B).
- [ ] API mode selector set to **`LIVE_GATEWAY`** (or **`LOCAL_SEARCH`** / **`MOCK`** if falling back — see Fallback Plan below).
- [ ] Terminal window open at repo root with `TARGET_URL` and `AUTH_TOKEN` exported for `tests/rate-limit/rate-limit-test.mjs`.
- [ ] Ensure seats `A1`, `A2` on the featured event are currently `available` (cancel prior test bookings if needed).

---

## Minute-by-Minute Run of Show

### `0:00 – 0:25` | Problem Statement & Cloud Architecture
- **On Screen:** Architecture slide or root `README.md` diagram showing Client (`React 19 + Vite + TypeScript + Tailwind`) → Google Cloud API Gateway + Firebase Auth → Search / Event / Booking services → Redis (seat locks) + Cloud SQL (bookings) + CDC pipeline + Google Pay (`TEST` mode).
- **Talking Points:**
  - *"High-demand ticket drops break on two classic problems: double-booking the same seat under concurrency, and stale search indexes when events change."*
  - *"We built a cloud-native Ticket Reservation System behind Google Cloud API Gateway with Firebase Auth, Redis 5-minute atomic seat locks, Cloud SQL ACID transactions, real-time CDC search sync, and Google Pay `TEST` mode checkout."*

---

### `0:25 – 0:50` | Search & Event Discovery (`GET /v1/search` → `GET /events/:id`)
- **On Screen (Tab A — User 1):**
  1. Type a typo-tolerant query (e.g., `dun` or `arijt`) and pick a city filter in the Search bar.
  2. Click the matching event card to open the **Event Details & Seat Map** page (`/event/:id`).
- **Talking Points:**
  - *"Search hits `GET /v1/search`, returning relevance-ranked `eventIds` from the search index. The frontend hydrates each event in parallel via `GET /events/:id` while preserving search rank."*
  - *"On the seat map, we render live availability across the 6×10 auditorium grid."*

---

### `0:50 – 1:25` | Atomic Seat Lock & Double-Booking Proof (`POST /bookings/lock-seat` → `409 Conflict`)
- **On Screen (Tab A — User 1, then Tab B — User 2):**
  1. **Tab A (User 1):** Select seats **`A1`** and **`A2`**, then click **Proceed to Checkout**.
  2. Point out the live **5-minute (`05:00`) countdown ring** on `/checkout`.
  3. **Tab B (User 2):** Open the exact same event, attempt to select/lock **`A1`**.
  4. Show the immediate **`409 Conflict`** toast/alert highlighting `unavailableSeats: ["A1"]`.
- **Talking Points:**
  - *"When User 1 locks `A1` and `A2`, the Booking Service executes an atomic Redis `SET seat:<EVENT_ID>:<SEAT_ID> EX 300 NX` with a 5-minute TTL."*
  - *"The moment User 2 tries to grab `A1`, the Booking Service rejects it with `409 Conflict` and `unavailableSeats: ["A1"]`—zero race conditions, zero double-bookings."*

---

### `1:25 – 2:00` | Google Pay `TEST` Mode Checkout & Confirmation (`POST /bookings/confirm` → `GET /bookings/history`)
- **On Screen (Tab A — User 1):**
  1. Show the itemized fare breakdown (base fare + 8% convenience fee) and the official **Pay with Google Pay** button rendered by `GooglePaySlot.tsx`.
  2. Click **Pay with Google Pay**, select a Google Pay `TEST` card in the sheet, and confirm.
  3. Watch the confirmation screen transition, then navigate to **My Bookings** (`/my-bookings`).
  4. Show the new `CONFIRMED` booking record with its `bookingId`, seats `A1, A2`, and timestamp.
- **Talking Points:**
  - *"Checkout uses the official Google Pay Web JS SDK in `TEST` mode—no real card is charged. On authorization, `GooglePaySlot` passes the test payment token to `POST /bookings/confirm`."*
  - *"The Booking Service commits the booking and `booking_seats` atomically in MySQL, deletes the Redis lock keys, and the reservation immediately appears in **My Bookings**."*

---

### `2:00 – 2:35` | Live CDC Search Sync & API Gateway Rate-Limit Verification
- **On Screen (Terminal + Tab A):**
  1. **CDC Sync (10s):** Create or update a demo event in the Event Service (or show an indexed event update propagating via Pub/Sub / CDC pipeline) and re-run a quick search on Tab A showing the updated title/event live in search results.
  2. **Rate-Limit Proof (25s):** Run the zero-dependency rate-limit QA script in the terminal:
     ```bash
     TARGET_URL="https://<GATEWAY_HOST>/v1/search?q=test" \
     AUTH_TOKEN="<FIREBASE_ID_TOKEN>" \
     REQUEST_COUNT=50 CONCURRENCY=10 \
     node tests/rate-limit/rate-limit-test.mjs
     ```
  3. Point to the printed status histogram (`200 OK`, `429 Too Many Requests`, `p95 Latency`) and the green **`PASS: Rate limiting triggered`** line.
- **Talking Points:**
  - *"On the backend, event mutations flow asynchronously through our CDC pipeline so search stays fresh without dual-writing."*
  - *"And to prove the API Gateway protects our services under burst traffic, our Node.js rate-limit script fires 50 concurrent requests and verifies `429 Too Many Requests` triggers as configured."*

---

### `2:35 – 3:00` | QA Automation, Team Ownership & Wrap-Up
- **On Screen:** Brief glimpse of `tests/postman/ticket-reservation.postman_collection.json` (or Newman CLI summary) and team role credits.
- **Talking Points:**
  - *"Every contract—happy path, `401` auth checks, `409` seat conflicts, and declined payment tokens—is backed by our shared `docs/api-contracts.md` spec and automated Newman/Postman QA suite."*
  - *"Built collaboratively across 5 roles: API Gateway & Infra, Frontend UI, Event & Search CDC, Booking & Redis/MySQL, and Payments, QA & Docs. Thank you!"*

---

## Backup & Fallback Plan (If Live Cloud / Wi-Fi / Ad-Blocker Misbehaves)

| Failure Scenario | Immediate Recovery Action (Stay Calm, <5s Switch) |
| :--- | :--- |
| **Conference Wi-Fi drops or Cloud Gateway returns `503`** | Flip the frontend navbar API mode toggle to **`MOCK`** (or let Search auto-fallback to cached events). The 6×10 seat map, 5-minute lock timer, User 1 vs. User 2 `409 Conflict` demo, and *My Bookings* all work 100% locally in-browser. |
| **Google Pay script blocked by browser/ad-blocker** | Show the built-in **Google Pay Unavailable** fallback card with **Retry Google Pay** (highlight graceful degradation!), then switch to a pre-tested clean Chrome Guest window with no extensions. |
| **User accidentally closes Google Pay sheet (`CANCELED`)** | Turn it into a feature highlight: point out the error banner showing that the **5-minute seat lock timer is preserved**, then click **Pay with Google Pay** again to succeed. |
| **CDC pipeline has cold-start lag (>10s)** | Show the pre-recorded 15-second clip or terminal log of the CDC event arriving in the search index while moving directly into the rate-limit terminal proof. |
| **Live Gateway rate limit not firing in `50` requests** | Re-run with higher burst: `REQUEST_COUNT=150 CONCURRENCY=25 node tests/rate-limit/rate-limit-test.mjs`, or display the saved Newman + rate-limit test output screenshot from dry run. |
