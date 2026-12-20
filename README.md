# Ticket Reservation System

A BookMyShow-style ticket reservation web application built on **Google Cloud** and **TypeScript**. Users can search movies and events, browse event details, select seats on an interactive seat map with temporary distributed locking, pay via Google Pay (test mode), and receive confirmed bookings.

> **Status:** Planning & Architecture Setup — ready for service scaffolding and collaborative pull requests.

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Tech Stack (Google Cloud Mapping)](#tech-stack-google-cloud-mapping)
- [Core Booking & CDC Logic](#core-booking--cdc-logic)
- [Services & Components](#services--components)
- [Data Stores & Schema](#data-stores--schema)
- [Repository Structure](#repository-structure)
- [Local Development & Cost Notes](#local-development--cost-notes)
- [CI/CD & Deployment](#cicd--deployment)
- [Contributing Workflow](#contributing-workflow)
- [Roadmap](#roadmap)

---

## Overview

The platform enables an end-to-end event and movie ticketing flow:

1. **Search & Discovery** — Users search for movies, shows, or events with fast, up-to-date search results.
2. **Seat Selection & Locking** — Users view available seats and temporarily lock chosen seats while checking out, preventing double-bookings.
3. **Payment & Confirmation** — Users complete payment through Google Pay API (`TEST` mode). Confirmed reservations are persisted atomically in a relational database and locks are released.
4. **Live Search Sync** — Any event creation or update flows through a Change Data Capture (CDC) pipeline to keep the search index synchronized.

---

## Architecture

```
Client (Angular on Firebase Hosting)
  │
  ▼
API Gateway (Google Cloud API Gateway + Firebase Authentication)
  ├──► Search Service (Cloud Run) ──► Vertex AI Search / Elastic Cloud
  ├──► Event Service  (Cloud Run) ──► Firestore / Cloud Bigtable ──► Pub/Sub ──► Cloud Run Function ──► Search Index
  └──► Booking Service (Cloud Run)
         ├──► Memorystore for Redis (5-min TTL seat locks)
         ├──► Google Pay API (TEST mode)
         └──► Cloud SQL for MySQL (users, bookings, booking_seats)
```

### Visual System Flow

```mermaid
flowchart LR
    Client["Client UI<br/>(Angular + Firebase Hosting)"]
    GW["API Gateway<br/>(Auth, Rate Limit, Routing)"]
    Auth["Firebase Authentication<br/>(Google Sign-In)"]

    Search["Search Service<br/>(Node.js TS / Cloud Run)"]
    Event["Event Service<br/>(Node.js TS / Cloud Run)"]
    Booking["Booking Service<br/>(Node.js TS / Cloud Run)"]

    EventDB[("Event Store<br/>Firestore / Cloud Bigtable")]
    SearchIdx[("Search Index<br/>Vertex AI Search / Elastic Cloud")]
    PubSub["Pub/Sub"]
    CDC["CDC Sync Function<br/>(Cloud Run Functions)"]

    Redis[("Memorystore for Redis<br/>Seat Locks (5-min TTL)")]
    MySQL[("Cloud SQL for MySQL<br/>Final Bookings")]
    GPay["Google Pay API<br/>(TEST Mode)"]

    Client --> GW
    GW -. token check .-> Auth
    GW --> Search
    GW --> Event
    GW --> Booking

    Search --> SearchIdx
    Event --> EventDB
    Event -->|publish event changed| PubSub
    PubSub --> CDC
    CDC --> SearchIdx

    Booking --> Redis
    Booking --> GPay
    Booking --> MySQL
```

---

## Tech Stack (Google Cloud Mapping)

TypeScript is used across both frontend and backend so the entire codebase shares one primary language.

| Component | Google Cloud / Tooling | Notes |
| --- | --- | --- |
| **Client (UI)** | Angular + Firebase Hosting | Single-page web app; TypeScript end-to-end |
| **API Gateway** | Google Cloud API Gateway + Firebase Authentication | Auth token verification, rate limiting, and service routing |
| **Backend Services** | Node.js (TypeScript) on Cloud Run | Containerized microservices (`search`, `event`, `booking`) with HTTPS endpoints |
| **Event Store (NoSQL)** | Firestore (or Cloud Bigtable) | Stores event metadata; Firestore offers a schema-free start with free tier |
| **Search Index** | Vertex AI Search (or Elastic Cloud via GCP Marketplace) | Powers fast event/movie search |
| **CDC Pipeline** | Pub/Sub + Cloud Run functions | Keeps search index synchronized whenever events change |
| **Seat Lock Cache** | Memorystore for Redis | Ephemeral 5-minute TTL locks per seat to prevent double-booking |
| **Bookings Database** | Cloud SQL for MySQL | Relational ACID storage (`users`, `bookings`, `booking_seats`) |
| **Payment Gateway** | Google Pay API (`TEST` mode) | Test cards only; no real monetary transactions |
| **CI / CD** | Cloud Build + Artifact Registry | Automated build and deploy pipeline triggered on GitHub pushes |

---

## Core Booking & CDC Logic

### Booking Sequence

```mermaid
sequenceDiagram
    actor User
    participant UI as Angular Client
    participant GW as API Gateway
    participant BS as Booking Service
    participant Redis as Redis (Seat Lock)
    participant Pay as Google Pay (TEST)
    participant DB as Cloud SQL (MySQL)

    User->>UI: Pick seats
    UI->>GW: POST /lock-seat
    GW->>BS: Forward authenticated request
    BS->>Redis: SET seat:EVENT:A1 EX 300 NX
    alt Key already exists
        Redis-->>BS: nil (already locked)
        BS-->>UI: 409 Conflict (Seat taken)
    else Lock acquired
        Redis-->>BS: OK (5-minute TTL)
        BS-->>UI: Lock confirmed
        User->>UI: Complete checkout
        UI->>Pay: Process payment (TEST mode)
        Pay-->>UI: Payment token / success
        UI->>GW: POST /confirm
        GW->>BS: Forward request
        BS->>DB: BEGIN TRANSACTION (save booking + booking_seats)
        DB-->>BS: COMMIT
        BS->>Redis: DEL seat:EVENT:A1
        BS-->>UI: Booking confirmed
    end
```

### Key Guarantees

1. **Temporary Seat Lock (`5-minute TTL`)**
   When a user selects seats, the Booking Service creates a Redis key per seat (e.g., `seat:EVENT:A1`) with a 5-minute expiry. If the key already exists, the request is rejected because the seat is currently held or taken.
2. **Atomic Booking Persistence**
   Once payment succeeds through the Google Pay API (`TEST` mode), the Booking Service writes the booking record and associated seat IDs into MySQL inside a single database transaction, then deletes the Redis seat locks.
3. **Automatic Lock Recovery**
   If payment fails, the user abandons checkout, or the 5-minute window expires, the Redis lock expires automatically and the seat becomes available again without manual cleanup.
4. **Fresh Search Results via CDC**
   Whenever an event is added or updated in the Event Service, an `event changed` message is published to Pub/Sub. A Cloud Run function consumes the message and updates the search index so search results never go stale.

---

## Services & Components

- **Frontend (`frontend/`)**
  Angular application hosted on Firebase Hosting featuring:
  - Search page
  - Event details page
  - Interactive seat map
  - Checkout page (with Google Pay test integration)
  - *My Bookings* history page
- **API Gateway (`gateway/`)**
  Google Cloud API Gateway configuration for routing requests to backend services, enforcing rate limits, and validating Firebase Authentication tokens (Google Sign-In).
- **Event & Search Service (`event-service/`, `search-service/`)**
  - Manages events in Firestore/Bigtable (`id`, `name`, `venue`, `artist_id`, `description`, `seat_ids`)
  - Publishes change events to Pub/Sub for CDC search indexing
  - Exposes `/search` endpoint backed by Vertex AI Search or Elastic Cloud
- **Booking Service (`booking-service/`)**
  - Handles Redis seat locking and Cloud SQL MySQL booking transactions
  - Core endpoints: `lock-seat`, `confirm`, `cancel`, `history`
- **CDC Sync Function (`cdc-sync/`)**
  Cloud Run function subscribed to Pub/Sub to update the search index when event documents change.
- **QA & API Tests (`tests/` / Postman collections)**
  API contract verification, rate-limit testing, and end-to-end flow checks (`search -> seats -> pay -> booking`).

---

## Data Stores & Schema

### Event Store (Firestore / Cloud Bigtable)
Each event record tracks:
- `id` — Unique event identifier
- `name` — Event or movie title
- `venue` — Venue name / location
- `artist_id` — Performer / organizer / cast reference
- `description` — Event summary
- `seat_ids` — List of available/configured seat identifiers

### Bookings Database (Cloud SQL for MySQL)
Core relational tables:
- `users` — Registered user profiles mapped to Firebase Auth UIDs
- `bookings` — Confirmed and cancelled booking headers, timestamps, and payment status
- `booking_seats` — Individual seats linked to each booking

### Seat Lock Store (Memorystore for Redis)
- Key pattern: `seat:<EVENT_ID>:<SEAT_ID>` (e.g., `seat:EVENT:A1`)
- TTL: `300` seconds (5 minutes)

---

## Repository Structure

This repository uses a monorepo layout with one folder per service/component:

```text
Ticket-Reservation-System/
├── frontend/          # Angular web app (Firebase Hosting)
├── gateway/           # Cloud API Gateway OpenAPI specs & auth config
├── event-service/     # Node.js (TS) Event Service (Cloud Run)
├── search-service/    # Node.js (TS) Search Service (Cloud Run)
├── booking-service/   # Node.js (TS) Booking Service (Cloud Run)
├── cdc-sync/          # Cloud Run function for Pub/Sub -> Search Index sync
├── tests/             # Postman collections, API tests, & QA scripts
└── README.md
```

*(Service folders will be added via pull requests as modules are scaffolded.)*

---

## Local Development & Cost Notes

> **Cost Tip:** Managed **Cloud SQL** and **Memorystore for Redis** are not covered by always-free tiers. During development and testing:
> - Use **Google Cloud free-trial credits** or **GDG / Cloud Skills Boost credits** when provisioning cloud instances, **or**
> - Run **Redis** and **MySQL** locally via Docker containers while building and testing services locally.
> - Use **Google Pay API in `TEST` mode** with test cards only.

---

## CI/CD & Deployment

- **Container Registry:** Artifact Registry stores built Docker images for Cloud Run services.
- **Automated Builds:** Cloud Build triggers on pushes/merges to `main` to build container images and deploy updates to Cloud Run and Firebase Hosting.

---

## Contributing Workflow

1. **One folder per service** — Keep each service isolated in its own directory (`frontend/`, `booking-service/`, etc.).
2. **Agree on API contracts first** — Define and review request/response JSON shapes before implementing endpoints.
3. **Branch & small Pull Requests** — Create a feature branch from `main`, keep PRs focused and small, and open a PR for review before merging.
4. **Verify locally** — Test endpoints (e.g., via Postman or unit/integration tests) before requesting a merge.

---

## Roadmap

- **Week 1 — Foundation:** Set up GCP project, repository, IAM access, agreed API contracts (JSON shapes), and hello-world deployments with live URLs for each service.
- **Week 2 — Isolated Service Builds:** Build each service independently using dummy/test data and validate APIs in Postman.
- **Week 3 — End-to-End Integration:** Wire all services behind API Gateway, enable Firebase Auth, connect Pub/Sub CDC sync, and verify Google Pay (`TEST` mode) across `search -> seats -> pay -> booking`.
- **Week 4 — Hardening & Showcase:** Bug fixes, API Gateway rate-limit testing, documentation polish, and 3-minute demo video.
