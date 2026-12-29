# Event & Search Services (Cassandra, CDC, Elasticsearch)

Backend documentation for `event-service` and `search-service`. For the project overview (frontend, booking, payments, overall architecture) see the [root README](../README.md), and for the request and response formats see the [API contracts](api-contracts.md).

Events are stored in **Cassandra** and kept searchable in **Elasticsearch** through a Change Data Capture (CDC) pipeline. The Event Service never writes to Elasticsearch itself. It writes to Cassandra, and the pipeline copies every insert, update and delete into the search index.

## Architecture

```mermaid
flowchart LR
    F[Frontend<br/>localhost:3000] --> ES1[event-service<br/>:8080]
    F --> SS[search-service<br/>:8081]
    ES1 -->|write| C[(Cassandra)]
    C -->|commit log| D[Debezium]
    D -->|change events| K[[Kafka]]
    K --> L[Logstash]
    L -->|index| E[(Elasticsearch)]
    SS -->|search| E
    E --> B[Kibana]
```

| Component | Job | Port |
|---|---|---|
| `event-service` | CRUD and seat reservation for events, stored in Cassandra | 8080 |
| `search-service` | Full-text search and filtering over events in Elasticsearch | 8081 |
| Cassandra | Source database (keyspace `cql_pratice`, table `events`, CDC enabled) | 9042 |
| Debezium Cassandra connector | Reads Cassandra's CDC log and publishes change events | none |
| Kafka | Holds the change events (topic `cassandra.cql_pratice.events`) | 9092 |
| Logstash | Reshapes change events and writes them to Elasticsearch | none |
| Elasticsearch | Search database (`events` index) | 9200 |
| Kibana | Web UI to inspect the data | 5601 |

## Project structure

```text
.
├── event-service/          Spring Boot app, writes events to Cassandra (has a Dockerfile)
├── search-service/         Spring Boot app, searches events in Elasticsearch (has a Dockerfile)
├── debezium/               Debezium connector configuration
├── logstash/pipeline/      Logstash pipeline (cdc.conf)
├── docker-compose.yml      Runs the whole stack: both services plus Cassandra, Kafka, Debezium, Elasticsearch, Logstash, Kibana
├── docker-compose.build.yml Optional override that builds the service images from source
├── .github/workflows/      Workflow that publishes the service images
├── docs/                   Documentation (this file and the API contracts)
└── README.md               Main project README
```

## Docker images

| Service | Image |
|---|---|
| event-service | `ghcr.io/ansika-singh/ticket-event-service:latest` |
| search-service | `ghcr.io/ansika-singh/ticket-search-service:latest` |

The images are built for `linux/amd64` and `linux/arm64`. Each image contains only its Spring Boot app and still needs Cassandra (`event-service`) or Elasticsearch (`search-service`), which the compose file starts.

## Run everything with Docker (recommended)

Needs only Docker Desktop and about 8 GB RAM; no JDK or Maven is required.

```bash
git clone https://github.com/Ansika-Singh/Ticket-Reservation-System.git
cd Ticket-Reservation-System
docker compose pull
docker compose up -d
docker compose ps
```

The first run downloads several large images and the Debezium connector JAR. `cassandra-init` creates the keyspace and the `events` table (with `cdc = true`), and `es-init` creates the Elasticsearch index template. Wait until the long-running containers are up.

- Event service: http://localhost:8080/events (also available as `/eventService`)
- Search service: http://localhost:8081/v1/search
- Kibana: http://localhost:5601

Stop the stack with `docker compose down` (add `-v` to delete data).

To run one service alone:
```bash
docker run -p 8081:8081 -e SPRING_ELASTICSEARCH_URIS=http://host.docker.internal:9200 ghcr.io/ansika-singh/ticket-search-service:latest
```

### Build the images from source

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

### Publishing the images (maintainers)

The workflow runs on pushes to `main` that change `event-service/`, `search-service/` or the workflow file itself (so frontend and docs changes do not trigger it), on `v*` tags, and manually (Actions > Publish Docker images > Run workflow). After the first run, set each package to Public under the account's Packages > Package settings > Change visibility. Images are published under the name of the repository owner (`ghcr.io/ansika-singh/...` for this repo), so update the image names in `docker-compose.yml` if the owner changes.

## Run the services locally (for development)

Needs Docker Desktop, JDK 21, and about 8 GB RAM. Each service ships with the Maven wrapper, so a separate Maven install is not needed.

### 1. Start only the infrastructure

This leaves ports 8080 and 8081 free for locally running the services.

```bash
docker compose up -d cassandra cassandra-init kafka debezium-cassandra elasticsearch es-init logstash kibana
docker compose ps
```

### 2. Start the services

In two terminals:

```bash
cd event-service && ./mvnw spring-boot:run
cd search-service && ./mvnw spring-boot:run
```

## Event model

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Generated by the service on create |
| `name` | text | Event title |
| `description` | text | Event summary |
| `venue` | text | Venue name |
| `location` | text | City or area, used as a search filter |
| `eventDate` | text | `yyyy-MM-dd`, used as a search filter |
| `artistId` | text | Performer or organizer reference |
| `seat_ids` | list of text | Seats still available. This is the JSON name, as in the [API contracts](api-contracts.md). `seats` is still accepted on input, and the Cassandra column and the Elasticsearch field are still called `seats` |

Display fields from the [API contracts](api-contracts.md) (`EventItem`). They are optional on input, and are left out of the JSON when not set, so the frontend can use its own defaults:

| Field | Type | Notes |
|---|---|---|
| `showTime` | text | For example `07:30 PM` |
| `category` | text | `Movies`, `Concerts`, `Comedy` or `Sports` |
| `price` | integer | Unit ticket price in INR |
| `posterUrl` | text | Poster image URL |
| `formatTag` | text | Optional badge, for example `IMAX 3D` |
| `posterTheme` | text | Optional UI theme: `crimson`, `amber`, `slate` or `emerald` |

These are stored in Cassandra but are not copied to Elasticsearch, because search does not use them (the frontend applies `category` itself after loading each event). `updateEvent` updates every field above except `id`.

## API

### event-service (`:8080`)

| Method | Path | Purpose |
|---|---|---|
| POST | `/events` | Create an event |
| GET | `/events` | List all events |
| GET | `/events/{id}` | Get one event (the route the frontend and the QA tests use) |
| PUT | `/events/{id}` | Update an event |
| DELETE | `/events/{id}` | Delete an event |

Every `/events` route is also available under the original `/eventService` prefix, for example `GET /eventService/{id}`. Event IDs are UUIDs.

Errors use the standard body from the API contracts, `{ "timestamp", "status", "error", "message" }`:

| Status | When |
|---|---|
| `404` | The event ID does not exist (`GET`, `PUT`, `DELETE`, reserve) |
| `400` | The ID is not a valid UUID, or the request body is not valid JSON |
| `409` | A seat being reserved is already taken, for example `Seats already taken: A1, A2` |

| PUT | `/eventServiceFeignClient/{id}?requestedSeats=A1&requestedSeats=A2` | Reserve seats |
| POST, GET, PUT, DELETE | `/movieService` | Movie CRUD |

### search-service (`:8081`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/search?q=&location=&date=&page=&size=` | Search events (`date` is `yyyy-MM-dd`, `size` max 50) |
| GET | `/internal/v1/events` | List indexed events |
| PUT | `/internal/v1/events/{id}` | Index one event |
| POST | `/internal/v1/events/bulk` | Index many events |
| DELETE | `/internal/v1/events/{id}` | Remove an event from the index |

Both services allow cross-origin requests from `http://localhost:3000` (methods `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`). To allow another origin, edit `CorsConfig` in the respective service.

## Test the pipeline

1. Create an event:

```bash
curl -X POST http://localhost:8080/events \
  -H 'Content-Type: application/json' \
  -d '{"name":"Music Night","description":"Live set","venue":"Phoenix Arena","location":"Bengaluru","eventDate":"2027-01-15","artistId":"a1","showTime":"07:30 PM","category":"Concerts","price":500,"posterUrl":"https://example.com/music-night.jpg","seat_ids":["A1","A2"]}'
```

2. Check that the change reached Kafka:

```bash
docker exec -it kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:29092 --topic cassandra.cql_pratice.events --from-beginning
```

3. Check that it reached Elasticsearch, including `location` and `eventDate`:

```bash
curl "http://localhost:9200/events/_search?pretty"
```

4. Search through the service:

```bash
curl "http://localhost:8081/v1/search?q=music&location=bengaluru"
```

## How the CDC pipeline shapes data

`logstash/pipeline/cdc.conf` reads the Debezium events and:

- unwraps each Cassandra cell (`{value, set, deletion_ts}`) into a plain field,
- skips columns that were not part of an update, so partial updates do not overwrite existing values with null,
- renames Cassandra's lowercase columns `artistid` and `eventdate` to `artistId` and `eventDate`,
- keeps only whitelisted fields (`id`, `name`, `description`, `venue`, `artistId`, `seats`, `location`, `eventDate`) before sending to Elasticsearch.

If you add a field to the `Event` model, add it to the Cassandra table (the `CREATE TABLE` and an `ALTER TABLE ... ADD IF NOT EXISTS` line in `cassandra-init`, so existing databases get it too). If the field must be searchable, also add it to the `prune` whitelist in `cdc.conf` and to the index template in `es-init`; otherwise it is dropped before indexing, which is intended for display-only fields such as `showTime` and `price`. Restart Logstash after any change: `docker compose restart logstash`.

## Troubleshooting

| Problem | What to check |
|---|---|
| Image download fails with `tls: bad record MAC` | Network issue. Retry, or switch networks |
| No Kafka topic | Is the table set to `cdc = true`? Is `debezium-cassandra` running? Check `docker compose logs debezium-cassandra` |
| Events are delayed | Run `docker exec cassandra nodetool flush` |
| Topic has data but Elasticsearch is empty | `docker compose logs logstash` |
| `location` or `eventDate` missing in Elasticsearch | Confirm both are in the `prune` whitelist in `cdc.conf` and Logstash was restarted |
| Browser blocks a frontend request | The frontend must run on `http://localhost:3000`, or update `CorsConfig` |
| Cassandra rejects writes | The CDC directory may be full. Make sure Debezium is consuming it |
| Event service fails with an undefined column such as `showtime` | The table was created before these columns existed. Run `docker compose up -d` so `cassandra-init` adds them, then restart `event-service`. If events stop reaching Elasticsearch after that, run `docker compose restart debezium-cassandra` |
| `docker compose pull` says the service image is not found or denied | The image is not published yet or its package is still private; build from source with `docker-compose.build.yml` |
| A service container keeps restarting | Check `docker compose logs event-service` or `docker compose logs search-service` |
| Port 8080 or 8081 is already in use | A service is running both locally and in Docker; stop one |

## Service READMEs

- [`event-service/README.md`](../event-service/README.md): Cassandra background notes
- [`search-service/README.md`](../search-service/README.md): Elasticsearch search details
