# RouteOps

RouteOps is a portfolio-grade API for delivery management and, in future iterations, route optimization. This first milestone provides a production-minded foundation and a complete delivery lifecycle while deliberately remaining a modular monolith.

## Scope

The current version can create deliveries, list them with pagination and filters, retrieve one by ID, edit its details, advance its status, and cancel it. It does not yet calculate routes, communicate through Kafka, cache with Redis, provide a frontend, or deploy cloud infrastructure.

## Architecture

The codebase is one Spring Boot application and one Maven module. Package boundaries keep responsibilities explicit without introducing abstractions that have no current use:

```text
com.wmsalves.routeops
├── deliveries
│   ├── domain              # Delivery lifecycle and business rules
│   ├── application         # Use-case orchestration and repository port
│   └── infrastructure
│       ├── persistence     # JPA entity, mapper, and PostgreSQL adapter
│       └── web             # REST controller and API DTOs
└── shared.infrastructure   # Cross-cutting configuration and error handling
```

The domain model does not depend on JPA or HTTP. Controllers translate and validate requests, application services coordinate use cases, and the domain enforces lifecycle rules. JPA entities never cross the API boundary.

## Technology stack

- Java 25
- Spring Boot 3.5
- Maven and Maven Wrapper
- PostgreSQL 17
- Spring Data JPA and Flyway
- Bean Validation
- Spring Boot Actuator
- Springdoc OpenAPI / Swagger UI
- JUnit 5, Mockito (through Spring Boot Test), and Testcontainers
- Docker Compose
- GitHub Actions

## Requirements

- Java 25 or newer (the project compiles with a Java 25 release target)
- Docker with Docker Compose
- No local Maven installation is required

## Run locally

1. Optionally copy `.env.example` to `.env` and change the local-only database values. Both Docker Compose and Spring Boot load this file.
2. Start PostgreSQL:

   ```bash
   docker compose up -d
   ```

3. Start the application:

   ```bash
   ./mvnw spring-boot:run
   ```

   On Windows PowerShell, use `./mvnw.cmd spring-boot:run`.

Flyway applies the schema automatically at startup. The default settings match `compose.yaml`. Application-specific overrides are available through `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD`; do not commit real credentials.

Once running:

- Swagger UI: <http://localhost:8080/swagger-ui.html>
- OpenAPI JSON: <http://localhost:8080/v3/api-docs>
- Health check: <http://localhost:8080/actuator/health>

Stop the database with `docker compose down`. Add `-v` only when you intentionally want to remove the local database volume.

## Run tests

```bash
./mvnw test
./mvnw verify
```

`test` runs fast domain unit tests. `verify` also runs endpoint integration tests against an ephemeral, real PostgreSQL container and therefore requires Docker. The CI workflow executes `verify` on every pull request and push to `main`.

## API endpoints

All dates are represented in UTC using ISO 8601.

| Method  | Path                                | Purpose                                                  |
| ------- | ----------------------------------- | -------------------------------------------------------- |
| `POST`  | `/api/v1/deliveries`                | Create a delivery                                        |
| `GET`   | `/api/v1/deliveries?page=0&size=20` | List deliveries (maximum page size: 100)                 |
| `GET`   | `/api/v1/deliveries/{id}`           | Retrieve a delivery                                      |
| `PUT`   | `/api/v1/deliveries/{id}`           | Replace the details of a `CREATED` or `PLANNED` delivery |
| `PATCH` | `/api/v1/deliveries/{id}/status`    | Advance to a valid status                                |
| `POST`  | `/api/v1/deliveries/{id}/cancel`    | Cancel a non-terminal delivery                           |

The list endpoint also accepts optional `status` and `priority` filters, for example `?status=PLANNED&priority=HIGH`.

Example creation request:

```json
{
  "description": "Medical supplies",
  "pickupAddress": "1 Pickup Street, Sao Paulo",
  "pickupLatitude": -23.55052,
  "pickupLongitude": -46.633308,
  "deliveryAddress": "2 Delivery Avenue, Rio de Janeiro",
  "deliveryLatitude": -22.906847,
  "deliveryLongitude": -43.172897,
  "priority": "HIGH"
}
```

Example status request:

```json
{
  "status": "PLANNED"
}
```

The allowed progression is:

```text
CREATED → PLANNED → IN_TRANSIT → DELIVERED
       ↘            ↘
         CANCELLED   CANCELLED
```

Cancellation is also valid directly from `CREATED`. `DELIVERED` and `CANCELLED` are terminal.

### Concurrency

Every delivery response includes a `version`, which increases with each change. `PUT` requires the `version` the client last read, in the same body as the fields being replaced, and answers `409 Conflict` if the delivery has changed since then. Status changes and cancellation do not take a version because the lifecycle rules already guard them; if two of them race, the losing request also receives `409 Conflict`.

### Errors

Errors use `application/problem+json` following RFC 7807 / RFC 9457 Problem Details, with field-level validation errors under the `errors` property.

## Technical decisions

- UUIDs are generated in the domain so new deliveries have identity before persistence.
- `Instant` and a UTC `Clock` make time semantics explicit and unit tests deterministic.
- Status transitions live in the domain model rather than controllers or persistence code.
- Explicit API DTOs and a persistence mapper prevent accidental coupling to the JPA model.
- Database constraints duplicate critical enum and coordinate invariants as a final integrity boundary.
- Results are ordered by `createdAt` descending. Page numbers below zero become zero; page sizes are clamped to `1..100`.
- Cancellation has an explicit action endpoint because it is a domain command, not resource deletion.
- Delivery details are editable only before transit starts; afterwards an address change would contradict what is already happening on the road.
- Optimistic locking uses a JPA `@Version` column instead of database locks, since conflicts are rare and requests should not wait on each other.
- Local Compose defaults are development-only values, not production secrets; every value can be overridden through environment variables.

## Roadmap

1. Add authentication/authorization.
2. Introduce drivers, vehicles, and route plans inside the modular monolith.
3. Implement real route optimization using a routing provider and auditable planning constraints.
4. Add observability, idempotency, and richer operational metrics.
5. Introduce Kafka or Redis only when concrete throughput and integration requirements justify them.
6. Add cloud infrastructure, deployment environments, and a frontend after the API boundaries stabilize.
