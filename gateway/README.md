# Ticket Reservation System — API Gateway, Auth & DevOps (`gateway/`)

Implements the **Gateway, Auth, and DevOps** layer for the Ticket Reservation System:
- **Node.js (TypeScript) Gateway & Hello Service** (`src/`): Cloud Run–ready service providing `/hello`, `/health`, Firebase ID token verification (RS256 against Google's JWKS), sliding-window rate limiting (`429 Too Many Requests`), CORS, and reverse-proxy routing to Search, Event, and Booking services.
- **Google Cloud API Gateway Spec** (`openapi-gateway.yaml`): OpenAPI 2.0 configuration with Firebase Auth JWT validation (`x-google-issuer`, `x-google-jwks_uri`, `x-google-audiences`), CORS, and quota rate limits.
- **CI/CD & Hosting** (`../cloudbuild.yaml`, `Dockerfile`, `../firebase.json`, `scripts/setup-gcp.sh`): Artifact Registry + Cloud Build + Cloud Run deployment pipeline and Firebase Hosting configuration.

---

## Local Quickstart

```bash
cd gateway
cp .env.example .env
npm install
npm run lint
npm test
npm run dev
```

The local gateway listens on `http://localhost:8090` by default:
- `GET http://localhost:8090/hello` — Hello-world & route summary
- `GET http://localhost:8090/health` — Health check
- `GET http://localhost:8090/v1/search?q=music` — Proxied to `SEARCH_SERVICE_URL` (`http://localhost:8081`)
- `GET http://localhost:8090/events/:id` — Proxied to `EVENT_SERVICE_URL` (`http://localhost:8080/eventService/:id`)
- `POST http://localhost:8090/bookings/*` — Requires `Authorization: Bearer <token>`, enforces rate limit, injects `x-user-id` + `x-gateway-secret`, and proxies to `BOOKING_SERVICE_URL` (`http://localhost:3001/api/bookings/*`)

### Testing Rate Limiting Locally

```bash
TARGET_URL="http://localhost:8090/v1/search?q=test" \
REQUEST_COUNT=50 CONCURRENCY=10 \
node ../tests/rate-limit/rate-limit-test.mjs
```

*(With default `RATE_LIMIT_MAX_REQUESTS=30`, burst requests trigger `429 Too Many Requests` cleanly.)*

---

## Firebase Auth Configuration

### Production (`NODE_ENV=production`)
Set `FIREBASE_PROJECT_ID=<your-gcp-project-id>` and `ALLOW_DEMO_TOKENS=false`.
The gateway verifies `Authorization: Bearer <FIREBASE_ID_TOKEN>` signatures using RS256 against:
`https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`
and validates `iss`, `aud`, `exp`, `iat`, and `sub`.

### Local Demo Mode (`NODE_ENV=development`)
When `ALLOW_DEMO_TOKENS=true`, the gateway also accepts the demo tokens emitted by `frontend/src/context/AppContext.tsx` (`user-sven-01`, `user-demo-02`) or `Bearer demo:<uid>` for local integration testing before connecting a live Firebase project.

---

## GCP & Firebase Setup Checklist

1. **Create GCP Project & Enable Billing/Credits**
   - Enable `run.googleapis.com`, `cloudbuild.googleapis.com`, `artifactregistry.googleapis.com`, `apigateway.googleapis.com`, `firebase.googleapis.com`, `identitytoolkit.googleapis.com`.
2. **Grant Team Access (IAM)**
   - Add teammates in **IAM & Admin** with least-privilege roles (`roles/run.developer`, `roles/artifactregistry.writer`, `roles/datastore.user`, `roles/pubsub.editor` as needed).
3. **Deploy Gateway & Hello Service**
   - Run `./gateway/scripts/setup-gcp.sh` (or connect GitHub to **Cloud Build** using `cloudbuild.yaml`).
4. **Enable Firebase Authentication & Hosting**
   - Link the GCP project in Firebase Console → **Authentication → Sign-in method → Enable Google**.
   - Deploy `frontend/dist` with `firebase deploy --only hosting` using root `firebase.json`.
5. **Update Frontend Gateway URL**
   - Paste the live API Gateway URL (`https://<GATEWAY_HOST>`) into `frontend/src/environments/environment.ts` (`gatewayUrl`).
