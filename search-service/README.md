# Event Search Service
 
A search service for an event booking system, built with **Spring Boot** and **Elasticsearch**. It supports full-text search with typo tolerance, filtering by location and date, and pagination.
 
The search API returns event IDs. Full event and seat details belong to the Event Service. The two services are not connected yet, so events are added through the internal indexing API.
 
## Contents
 
1. [Architecture](#architecture)
2. [Tech stack](#tech-stack)
3. [Project structure](#project-structure)
4. [How to run](#how-to-run)
5. [API reference](#api-reference)
6. [How the code works](#how-the-code-works)
7. [Elasticsearch concepts](#elasticsearch-concepts)
8. [The Elastic Stack](#the-elastic-stack)
9. [Inspect data in Elasticsearch](#inspect-data-in-elasticsearch)
10. [Troubleshooting](#troubleshooting)
11. [Known limitations](#known-limitations)
12. [Roadmap](#roadmap)
 
## Architecture
 
```mermaid
flowchart LR
    C[Client / Postman] --> S[Search Service :8081]
    S --> E[(Elasticsearch :9200)]
    K[Kibana :5601] --> E
```
 
A request travels through four layers and the answer comes back the same way:
 
```mermaid
flowchart LR
    A[Controller] --> B[Service] --> R[Repository] --> O[ElasticsearchOperations] --> E[(Elasticsearch)]
```
 
| Layer | Class | Job |
|---|---|---|
| Controller | `SearchController`, `EventIndexController` | Receives HTTP requests and validates input |
| Service | `EventSearchService` | Applies rules, converts objects, translates errors to 503 |
| Repository | `EventSearchRepository` | Builds and sends the Elasticsearch requests |
| Model | `EventDocument` | One event as stored in the `events` index |
| DTO | `EventRequest`, `BulkEventRequest`, `SearchResponse`, `BulkIndexResponse` | Shape of request and response JSON |
| Config | `EventIndexInitializer` | Creates the `events` index at startup |
| Exception | `GlobalExceptionHandler`, `ApiError` | Turns errors into clean JSON responses |
 
## Tech stack
 
| Component | Version |
|---|---|
| Java | 21 or later |
| Spring Boot | 4.2.0 |
| Spring Data Elasticsearch | managed by Spring Boot |
| Elasticsearch and Kibana | 9.5.6 |
| Build tool | Maven (wrapper included) |
| Lombok | `@Data` on the model class |
 
The Elasticsearch **server and the Java client must both be version 9**. An older server (for example 8.15.3) rejects the client with `status: 400`.
 
## Project structure
 
```text
src/main/java/com/SearchService/FiguringOut
├── FiguringOutApplication.java
├── config/       EventIndexInitializer
├── controller/   SearchController, EventIndexController
├── dto/          EventRequest, BulkEventRequest, BulkIndexResponse, SearchResponse
├── exception/    GlobalExceptionHandler, ApiError, ElasticsearchUnavailableException
├── model/        EventDocument
├── repository/   EventSearchRepository
└── service/      EventSearchService
src/main/resources/application.properties
src/test/java/...   controller and service tests
docker-compose.yml  Elasticsearch + Kibana
```
 
## How to run
 
### Prerequisites
 
- JDK 21 or later
- Docker Desktop (running)
- Git
- Postman or curl
 
### 1. Clone the repository
 
```bash
git clone https://github.com/acharnikhil72-commits/ticketBookingSystem-SearchService.git
cd ticketBookingSystem-SearchService
```
 
### 2. Start Elasticsearch and Kibana
 
The repository contains a `docker-compose.yml` that starts Elasticsearch 9.5.6 and Kibana 9.5.6 (single node, security disabled for local learning, ports bound to `127.0.0.1`).
 
```bash
docker compose up -d
```
 
The first run downloads large images and can take several minutes. Wait about a minute, then check:
 
```bash
docker ps
curl http://localhost:9200
```
 
The response should contain `"number" : "9.5.6"`. `Empty reply from server` means Elasticsearch is still starting.
 
If you already have containers named `elasticsearch9` and `kibana9`, start them instead:
 
```bash
docker start elasticsearch9 kibana9
```
 
Use only one Elasticsearch pair at a time, because both use ports 9200 and 5601.
 
### 3. Run the service
 
Windows:
 
```bat
mvnw.cmd spring-boot:run
```
 
Linux or macOS:
 
```bash
./mvnw spring-boot:run
```
 
You can also run `FiguringOutApplication` from your IDE.
 
The service starts on **http://localhost:8081** and creates the `events` index if it does not exist. Look for `Started FiguringOutApplication` in the log.
 
The Elasticsearch address is set in `src/main/resources/application.properties`:
 
```properties
spring.elasticsearch.uris=http://localhost:9200
server.port=8081
```
 
### 4. Check that it works
 
```bash
curl http://localhost:8081/actuator/health
curl "http://localhost:8081/v1/search"
```
 
### 5. Run the tests
 
```bash
mvnw.cmd clean test
```
 
### 6. Stop
 
```bash
docker compose stop
```
 
`docker compose down -v` also deletes the stored data.
 
## API reference
 
Base URL: `http://localhost:8081`
 
| Method | Endpoint | Description | Success |
|---|---|---|---|
| GET | `/v1/search` | Search events, returns IDs | 200 |
| GET | `/internal/v1/events` | List events with full details, paged | 200 |
| PUT | `/internal/v1/events/{id}` | Create or replace one event | 200 |
| POST | `/internal/v1/events/bulk` | Create or replace many events | 200 |
| DELETE | `/internal/v1/events/{id}` | Delete an event | 204 |
| GET | `/actuator/health` | Health check | 200 |
 
The `/internal` endpoints are meant for your own services. **Nothing protects them yet**, because the project has no authentication.
 
### Search parameters
 
| Parameter | Required | Default | Description |
|---|---|---|---|
| `q` | No | none | Searches name, description and venue, with typo tolerance |
| `location` | No | none | Filter by city, ignores case, exact spelling |
| `date` | No | none | Filter by date (`yyyy-MM-dd`) |
| `page` | No | 0 | Page number, starting at 0 |
| `size` | No | 10 | Page size, 1 to 50 |
 
### Add one event
 
`PUT /internal/v1/events/1`
 
```json
{
  "name": "Arijit Singh Live",
  "description": "Music concert",
  "venue": "Palace Grounds",
  "location": "Bengaluru",
  "eventDate": "2026-12-20",
  "artistId": "a1"
}
```
 
### Add many events
 
`POST /internal/v1/events/bulk` (send a JSON array, each event needs an `id`)
 
```json
[
  {
    "id": "2",
    "name": "Standup Comedy Night",
    "description": "Live comedy show",
    "venue": "Phoenix Arena",
    "location": "Bengaluru",
    "eventDate": "2026-12-25",
    "artistId": "a2"
  },
  {
    "id": "3",
    "name": "Sunburn Festival",
    "description": "Electronic music festival",
    "venue": "Open Grounds",
    "location": "Mumbai",
    "eventDate": "2026-12-28",
    "artistId": "a3"
  }
]
```
 
Response:
 
```json
{
  "indexedCount": 2,
  "events": [
    { "id": "2", "name": "Standup Comedy Night", "description": "Live comedy show", "venue": "Phoenix Arena", "location": "Bengaluru" },
    { "id": "3", "name": "Sunburn Festival", "description": "Electronic music festival", "venue": "Open Grounds", "location": "Mumbai" }
  ]
}
```
 
The response repeats what you sent. It is not read back from Elasticsearch.
 
### Search
 
```bash
curl "http://localhost:8081/v1/search?q=comedy&location=bengaluru&date=2026-12-25&page=0&size=10"
```
 
```json
{
  "eventIds": ["2"],
  "page": 0,
  "size": 10,
  "totalHits": 1,
  "totalPages": 1
}
```
 
| Try | Result |
|---|---|
| `/v1/search` | All event IDs |
| `/v1/search?q=comedy` | Events matching the word |
| `/v1/search?q=comdy` | Still finds `comedy` (typo tolerance) |
| `/v1/search?location=bengaluru` | Events in that city |
| `/v1/search?date=2026-12-25` | Events on that day |
| `/v1/search?page=1&size=2` | The second page of two results |
 
### List events with details
 
```bash
curl "http://localhost:8081/internal/v1/events?page=0&size=10"
```
 
### Delete
 
```bash
curl -X DELETE http://localhost:8081/internal/v1/events/3
```
 
### Errors
 
| Status | When |
|---|---|
| 400 | Invalid input: `size` over 50, negative `page`, wrong date format, broken JSON, empty list, blank required field |
| 405 | Wrong HTTP method (for example GET on the bulk URL) |
| 503 | Elasticsearch is not reachable |
 
```json
{ "timestamp": "2026-12-06T08:10:00Z", "status": 400, "error": "Bad Request", "message": "Invalid request" }
```
 
### Postman tips
 
- Choose **Body → raw → JSON** for requests with a body.
- Bulk needs **POST** and a JSON array. A single event uses **PUT** with the ID in the URL.
- A new event becomes searchable after Elasticsearch refreshes, usually within a second.
 
## How the code works
 
### `ElasticsearchOperations`, the central class
 
`ElasticsearchOperations` comes from Spring Data Elasticsearch and holds all the operations the repository needs: search, index, bulk index and delete. `EventSearchRepository` receives it through its constructor, and every call to Elasticsearch goes through it.
 
| Repository method | Does | Elasticsearch call |
|---|---|---|
| `search` | Finds matching event IDs | `operations.search` |
| `findAll` | Lists events with details, paged | `operations.search` |
| `index` | Saves or replaces one event | `operations.index` |
| `indexAll` | Saves many events in one request | `operations.bulkIndex` |
| `delete` | Removes an event by ID | `operations.delete` |
| `indexQuery` (private) | Wraps an event into an `IndexQuery` | none |
| `SearchResult` (nested record) | Carries IDs and the total count back to the service | none |
 
### Building a search
 
Three classes build the request. In SQL terms they play the role of `WHERE`, `ORDER BY` and `LIMIT`.
 
| Class | Comes from | Role |
|---|---|---|
| `Query` | Elasticsearch Java client (`co.elastic.clients...query_dsl`) | One condition, such as match, term or range |
| `BoolQuery` | Elasticsearch Java client | Combines conditions with `must`, `filter`, `should`, `must_not` |
| `NativeQuery` | Spring Data Elasticsearch | The whole request: query, sort, paging and total-hits setting |
 
| Clause | Must match? | Affects score? | Used for |
|---|---|---|---|
| `must` | Yes | Yes | `q` (text search) |
| `filter` | Yes | No | `location`, `date` |
 
```java
NativeQuery query = NativeQuery.builder()
    .withQuery(Query.of(value -> value.bool(boolQuery.build())))
    .withSort(sorts)
    .withPageable(PageRequest.of(page, size))
    .withTrackTotalHits(true)
    .build();
```
 
How `q` is searched:
 
```java
multiMatch.query(searchTerm)
          .fields("name^3", "description", "venue")   // name counts three times as much
          .fuzziness("AUTO");                         // tolerates spelling mistakes
```
 
| Word length | Edits allowed with `AUTO` |
|---|---|
| 1 to 2 letters | 0 |
| 3 to 5 letters | 1 |
| 6 or more | 2 |
 
Results are sorted by relevance score (only when `q` is given), then `eventDate`, then `id`. The `id` makes the order stable.
 
### Paging
 
`page` starts at **0**. Elasticsearch has no pages of its own. It uses `from` and `size`, and Spring converts them: `from = page × size`. `totalHits` is exact because of `withTrackTotalHits(true)`, and `totalPages` is calculated in the service. By default Elasticsearch refuses requests where `from + size` is above 10,000.
 
### Index creation
 
`EventIndexInitializer` runs once at startup. If the `events` index is missing, it creates it with settings and a mapping:
 
| Setting | Value |
|---|---|
| Shards | 1 |
| Replicas | 1 |
| `lowercase_normalizer` | Lowercases `keyword` values, so `Bengaluru` matches `bengaluru` |
 
| Field | Type |
|---|---|
| `id`, `artistId` | `keyword` |
| `name`, `description` | `text` |
| `venue` | `text` plus a `venue.keyword` subfield |
| `location` | `keyword` with the lowercase normalizer |
| `eventDate` | `date`, format `yyyy-MM-dd` |
 
If Elasticsearch is down at startup, the app still starts and logs a warning, but the index is **not** created. Restart the app once Elasticsearch is up. The settings only apply when the index is first created. To change them, delete the index (`curl -X DELETE http://localhost:9200/events`) and restart.
 
### MySQL with JPA compared to Elasticsearch with Spring Data
 
| MySQL with JPA | Elasticsearch with Spring Data |
|---|---|
| `spring.datasource.url` | `spring.elasticsearch.uris` |
| Hibernate | Spring Data Elasticsearch object mapping |
| `@Entity`, `@Column` | `@Document`, `@Field` |
| `JpaRepository` | `ElasticsearchRepository` |
| `EntityManager` | `ElasticsearchOperations` |
| `ddl-auto` creates tables | `createIndex = true` with a repository interface creates a missing index |
| JPQL or SQL | Query DSL (`NativeQuery`) |
 
This project uses `ElasticsearchOperations` with a hand-written repository, not a repository interface, because the search needs optional filters, fuzziness, boosting and custom sorting.
 
### Controllers and annotations
 
Two controllers separate the public search from the data-changing endpoints, so a gateway can expose `/v1/search` and block `/internal`.
 
| Annotation | Meaning |
|---|---|
| `@RestController` | Return values become JSON |
| `@RequestMapping` | Common URL prefix |
| `@GetMapping`, `@PutMapping`, `@PostMapping`, `@DeleteMapping` | HTTP method |
| `@PathVariable` | Value from the path, such as `{id}` |
| `@RequestParam` | Value after `?`. `required = false` makes it optional |
| `@RequestBody` | JSON body to Java object |
| `@Valid`, `@Validated`, `@Min`, `@Max` | Check input before your code uses it |
 
### Model and DTOs
 
| Class | Direction | Purpose |
|---|---|---|
| `EventDocument` | To and from Elasticsearch | The stored event. A normal class with Lombok `@Data`, `@NoArgsConstructor` and `@AllArgsConstructor` |
| `EventRequest` | Into PUT | Event data (the ID comes from the URL) |
| `BulkEventRequest` | Into bulk POST | Same fields plus `id` |
| `SearchResponse` | Out of search | IDs and paging details |
| `BulkIndexResponse` | Out of bulk POST | Count and the saved events |
 
DTOs are Java **records**: short classes whose fields are written once in the header, which get a constructor, accessors (`name()`), `equals`, `hashCode` and `toString`. Their values cannot change after creation. Lombok is not used on records.
 
Validation rules on the request DTOs:
 
| Annotation | Rule |
|---|---|
| `@NotBlank` | Text must contain something |
| `@NotNull` | Value must be present (`eventDate`) |
| `@Size(max = ...)` | Length limit: name 100, venue 200, location 100, artistId 100, description 5000 |
 
Location is optional when **searching**, but required when **storing** an event, because the stored value is what the filter compares against.
 
### Exception handling
 
`GlobalExceptionHandler` (`@RestControllerAdvice`) catches errors from both controllers.
 
| What goes wrong | Status |
|---|---|
| A body field breaks a rule on PUT | 400 with the field messages |
| Invalid query parameter, bad date, broken JSON, missing parameter, bulk validation | 400 |
| Elasticsearch call fails | 503 |
 
The service catches `DataAccessException` and `RestClientException` and rethrows `ElasticsearchUnavailableException`, so controllers know nothing about Elasticsearch.
 
### Tests
 
| Test class | Real part | Mocked part |
|---|---|---|
| `SearchControllerTest` (`@WebMvcTest`) | Controllers and error handling | Service |
| `EventSearchServiceTest` (Mockito) | Service | Repository |
 
No test runs a query against a real Elasticsearch.
 
## Elasticsearch concepts
 
| Elasticsearch | Rough database equivalent |
|---|---|
| Index | Table |
| Document | Row |
| Field | Column |
| Mapping | Schema |
 
- **Node:** one running Elasticsearch server.
- **Cluster:** a group of nodes (servers) working together.
- **Shard:** a piece of an index. A **replica** is a copy of a shard on another node.
- **Inverted index:** a lookup from each word to the documents that contain it. It is how searches stay fast.
- **`text` vs `keyword`:** `text` is split into words for full-text search. `keyword` is kept whole for exact matching, sorting and filters.
- **Near real time:** a saved document is searchable after the next refresh, about a second.
 
Every document has metadata next to your data:
 
```json
{
  "_index": "events",
  "_id": "2",
  "_source": {
    "id": "2",
    "name": "Standup Comedy Night",
    "venue": "Phoenix Arena",
    "location": "Bengaluru",
    "eventDate": "2026-12-25"
  }
}
```
 
- `_index`: the index (table) the document belongs to.
- `_id`: the document ID.
- `_source`: the original JSON you sent. When you create a document you supply the source, and Elasticsearch adds the metadata.
 
## The Elastic Stack
 
This project uses only Elasticsearch and Kibana, but the stack has more parts:
 
| Part | What it does |
|---|---|
| **Elasticsearch** | Stores, searches and analyses data |
| **Kibana** | Web interface for queries, dashboards and Dev Tools |
| **Logstash** | A data pipeline. It collects logs and other data, transforms it, and sends it to Elasticsearch, Kafka or many other destinations |
| **Beats** | A collection of lightweight data shippers that send logs and metrics from servers |
| **X-Pack** | Extra features: security, machine learning, graph (analysing relationships), performance monitoring, and a SQL API that can also translate SQL into Elasticsearch queries. Some features need a paid license |
 
## Inspect data in Elasticsearch
 
```bash
curl "http://localhost:9200/_cluster/health?pretty"
curl "http://localhost:9200/_cat/indices?v"
curl "http://localhost:9200/events/_search?pretty"
curl "http://localhost:9200/events/_doc/2?pretty"
curl "http://localhost:9200/events/_mapping?pretty"
curl "http://localhost:9200/events/_settings?pretty"
curl "http://localhost:9200/_cat/shards/events?v"
```
 
Kibana runs at http://localhost:5601 (open **Dev Tools** to run queries).
 
## Troubleshooting
 
| Problem | Fix |
|---|---|
| `status: 400` at startup from `indices.exists` | The server and the Java client must both be version 9 |
| `503` from the API | Run `docker ps` and confirm Elasticsearch is up |
| `Empty reply from server` from curl | Elasticsearch is still starting. Wait a minute |
| `events` index is missing | Restart the app while Elasticsearch is up |
| `405 Method Not Allowed` on bulk | Use POST, not GET or PUT |
| `400` on bulk | Send a JSON array, and give every event an `id` |
| `venue=` has no effect | There is no venue parameter. Use `q=` |
| Port already in use | Another app or Elasticsearch pair uses it. Stop it, or change `server.port` |
| Health is yellow | See the replica note below |
 
## Known limitations
 
- `location` is an exact filter. It ignores case but not spelling, so `bengalru` finds nothing. Only `q` tolerates typos.
- `number_of_replicas` is 1, so a single-node setup shows **yellow** health. Searches still work. Use 0 for green on one node.
- No authentication. Elasticsearch security is disabled for local use only.
- The bulk response count is the number of events sent. The code does not check per-item results from Elasticsearch.
- The Elasticsearch address is set in `application.properties`, not through an environment variable.
 
## Roadmap
 
- Connect the Event Service (Cassandra) to the Search Service
- Add a data sync pipeline
- Add a venue filter
- Add typo tolerance for location
- Enable security for non-local environments
 
