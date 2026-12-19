# BookHub Frontend

Dark cinematic ticket reservation frontend for Movies, Concerts, Stand-Up Comedy, and Live Sports built with React, TypeScript, Vite, and Tailwind CSS.

## Getting Started

```bash
npm install
npm run dev
```

The app runs at `http://localhost:3000`. No API keys or `.env` configuration are required for local development.

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite development server on port `3000`. |
| `npm run build` | Builds the production bundle into `dist/`. |
| `npm run preview` | Previews the production build locally. |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`). |
| `npm run clean` | Removes build output (`dist/` and any stale `server.js`). |

## Backend Modes

Switch modes live from the top navigation bar or change the default in `src/environments/environment.ts`:

- **`MOCK` (default):** Offline catalog of 8 seeded events with local fuzzy search, city/date/category filtering, pagination, 300-second seat locks, bookings, and User 1 / User 2 conflict testing in `localStorage`.
- **`LOCAL_SEARCH`:** Connects search to the Spring Boot + Elasticsearch Search Service at `http://localhost:8081` (`GET /v1/search` and `GET /internal/v1/events`) with parallel ID hydration preserving relevance order and automatic cached fallback if `:8081` is offline.
- **`LIVE_GATEWAY`:** Routes Search, Event Details, and Booking endpoints through the Google Cloud API Gateway with `Authorization: Bearer <token>` headers.

## Core Flows

- **Search & Discovery (`/`):** Debounced multi-filter search (`q`, `location`, `date`, `category`) with compact list view while searching and live seat availability indicators.
- **Seat Selection (`/event/:id`):** Interactive 6×10 theater grid (`A1`–`F10`) with center aisle, dynamic sightline preview, 6-seat max per transaction, and `409 Conflict` double-booking handling.
- **Checkout (`/checkout`):** Guarded route with a 5-minute countdown ring synced to the seat lock, automatic timeout release, INR (`₹`) fare breakdown, and an isolated Google Pay (`TEST MODE`) payment slot.
- **Tickets & History (`/booking-confirmation/:bookingId`, `/my-bookings`):** Digital ticket stub with QR code plus Confirmed / Cancelled tabs with instant cancellation that releases seats.
