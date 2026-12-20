# API QA Suite (Postman & Newman)

Automated API contract and end-to-end tests for the Ticket Reservation System, aligned with `docs/api-contracts.md` and `frontend/src/services/`.

## Files

| File | Purpose |
| :--- | :--- |
| `postman/ticket-reservation.postman_collection.json` | Full E2E flow (`search -> event details -> lock-seat -> confirm -> history -> cancel`) plus negative & security assertions (`400`, `401`, `409`, `400/402`) |
| `postman/local.postman_environment.json` | Local service URLs (`search:8081`, `event:8080`, `booking:8082`) and test variables |
| `postman/cloud.postman_environment.json` | Cloud API Gateway placeholder URL (`api-gateway-placeholder.uc.gateway.dev`) |

---

## Covered Scenarios

1. **`01 - E2E Happy Path`**
   - `GET /v1/search` — validates `SearchResponse` schema and captures `eventIds[0]` into `eventId`.
   - `GET /events/:id` — validates `EventItem` schema and calculates `totalAmount` (base fare + 8% convenience fee).
   - `POST /bookings/lock-seat` — asserts `200 OK`, `ttlSeconds: 300`, and future `expiresAt`.
   - `POST /bookings/confirm` — generates a Google Pay `TEST` mode token (`gpay_test_tok_*`), asserts `CONFIRMED` booking, and captures `bookingId`.
   - `GET /bookings/history?userId=...` — verifies the newly confirmed `bookingId` appears in history.
   - `POST /bookings/cancel` — cancels the booking and verifies `status: "CANCELLED"`.

2. **`02 - Negative & Security Cases`**
   - `GET /v1/search?date=19-12-2026` — asserts `400 Bad Request` (`ApiErrorShape`).
   - `GET /bookings/history` without `Authorization` header — asserts `401 Unauthorized`.
   - `POST /bookings/lock-seat` with invalid Bearer token — asserts `401 Unauthorized`.
   - `POST /bookings/lock-seat` for a seat already locked by another user (`secondaryUserId`) — asserts `409 Conflict` with `unavailableSeats`.
   - `POST /bookings/confirm` with missing (`""`) and declined (`"ERR_DECLINED_TEST"`) payment tokens — asserts `400` or `402` without issuing a `bookingId`.

---

## Running in Postman UI

1. Open Postman and click **Import**.
2. Import `tests/postman/ticket-reservation.postman_collection.json` and one environment file (`local.postman_environment.json` or `cloud.postman_environment.json`).
3. Select the imported environment in the top-right selector and populate **`authToken`** (Current Value only — never commit real Firebase tokens) and the live Gateway URL (if using `cloud`).
4. Open the collection menu (`...`) and click **Run collection** to execute all requests and view `pm.test(...)` results.

---

## Running via Newman CLI

Requires Node.js (`npx` available). Pass your Firebase ID token at runtime via `--env-var` so secrets are never written to disk:

### Local Environment

```bash
npx newman run tests/postman/ticket-reservation.postman_collection.json \
  -e tests/postman/local.postman_environment.json \
  --env-var "authToken=<YOUR_FIREBASE_ID_TOKEN>"
```

### Cloud (API Gateway) Environment

```bash
npx newman run tests/postman/ticket-reservation.postman_collection.json \
  -e tests/postman/cloud.postman_environment.json \
  --env-var "searchBaseUrl=https://<YOUR_GATEWAY_HOST>" \
  --env-var "eventBaseUrl=https://<YOUR_GATEWAY_HOST>" \
  --env-var "bookingBaseUrl=https://<YOUR_GATEWAY_HOST>" \
  --env-var "authToken=<YOUR_FIREBASE_ID_TOKEN>"
```

### Run a Single Folder

```bash
# Run only the E2E happy path
npx newman run tests/postman/ticket-reservation.postman_collection.json \
  -e tests/postman/local.postman_environment.json \
  --folder "01 - E2E Happy Path" \
  --env-var "authToken=<YOUR_FIREBASE_ID_TOKEN>"

# Run only negative & security cases
npx newman run tests/postman/ticket-reservation.postman_collection.json \
  -e tests/postman/local.postman_environment.json \
  --folder "02 - Negative & Security Cases" \
  --env-var "authToken=<YOUR_FIREBASE_ID_TOKEN>"
```

> **Security Note:** Keep `authToken` empty in committed environment JSON files. Always inject tokens via Postman's *Current Value* or Newman's `--env-var` flag.
