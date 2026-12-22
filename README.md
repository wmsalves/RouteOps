# RouteOps

RouteOps is a portfolio project for delivery operations: operators plan routes that leave a depot, drivers report each stop, and a daily overview shows what needs attention. It has a Spring Boot API and a React console, and deliberately remains a modular monolith.

## Scope

- **Planning:** build a route from the waiting deliveries, see arrival times and load, and ask for a better stop order that respects priorities and delivery windows.
- **Rules:** a vehicle cannot be overloaded, a delivery cannot be planned after its window ends, and a driver or vehicle cannot have two open routes on the same date, even with simultaneous requests.
- **Tracking:** drivers mark stops as delivered, with the name and signature of who received them, or failed, with a reason; failed deliveries can be rescheduled without losing history.
- **Daily overview:** every route of the day on a time axis, with delays and failures highlighted.
- **Access:** JWT authentication with three roles.

Distances and paths follow the streets when an OSRM server is configured, and fall back to straight lines when it is not available. The project does not yet use Kafka, Redis, or cloud infrastructure.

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
├── identity                # Users, login, JWT issuing, and access rules (same layers)
├── fleet                   # Drivers and vehicles (same layers)
├── geocoding               # Address search (same layers)
├── planning                # Route plans, schedule, optimizer, and daily overview (same layers)
├── demo                    # Fictional data, only in the dev and demo profiles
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
- Spring Security (OAuth2 Resource Server with self-issued JWTs)
- Spring Boot Actuator
- Springdoc OpenAPI / Swagger UI
- JUnit 5, Mockito (through Spring Boot Test), and Testcontainers
- React, TypeScript, Vite, Vitest, and Leaflet with OpenStreetMap tiles (web console)
- Playwright (end-to-end tests)
- Docker Compose
- GitHub Actions

## Requirements

- Java 25 or newer (the project compiles with a Java 25 release target)
- No local Maven installation is required
- Node.js 24 or newer for the web console
- Docker with Docker Compose, only to run against PostgreSQL or to run the integration tests

## Run locally without Docker

The `dev` Maven profile runs the application on an embedded H2 database, with no configuration:

```bash
./mvnw spring-boot:run -Pdev
```

On Windows PowerShell, use `./mvnw.cmd spring-boot:run "-Pdev"`.

Data is kept in `.data/`, which Git ignores. The first run creates a fictional day of operation in the Belo Horizonte area, with stops already delivered up to the current time except the last two of the driver below, and these users, all with the password `routeops-dev-password`:

| User                       | Role                             |
| -------------------------- | -------------------------------- |
| `admin@routeops.local`     | Administrator                    |
| `operador@routeops.local`  | Operator                         |
| `motorista@routeops.local` | Driver with a route for that day |

The routes belong to the day of the first run. To get a fresh day, stop the application and delete `.data/`.

These credentials and the signing secret are public, so use this mode only on your own machine. H2 is left out of the default build, so the application does not start with these settings in a normal deployment. H2 only imitates PostgreSQL, so the CI workflow remains the check against the real database.

## Run locally with PostgreSQL

1. Copy `.env.example` to `.env` and set `JWT_SECRET` to a random value with at least 32 characters; the application refuses to start without it. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to create the first administrator. Both Docker Compose and Spring Boot load this file.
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

## Demo profile

The `demo` Spring profile keeps a public demonstration on PostgreSQL, with the same fictional day as the `dev` profile. **It erases its database every day**, so give it a database of its own:

```bash
SPRING_PROFILES_ACTIVE=demo ./mvnw spring-boot:run
```

- `JWT_SECRET` and the database settings come from the environment, as in any deployment.
- The data is rebuilt once a day: within two minutes of the day changing or, if the application was suspended then, when it starts again. Checking the date instead of using a fixed time works even if the hosting service suspends the application at night. Users are kept, so open sessions remain valid.
- During the day, the seeded routes follow the clock. What visitors change stays as they left it, and the demo driver always has a route with stops to finish.
- The sign-in screen offers three entries instead of asking for a password: operator, driver, and the page that a recipient sees. There is no administrator, and the user passwords are random and never shown.
- Every visitor shares the same data, so what one types is visible to the others until the next rebuild.
- Visitors can create a limited number of deliveries, routes, and vehicles per day; after that, the API answers `429` until the next rebuild.
- When an OSRM server is configured, one request brings the streets between all the seeded addresses, before the rebuild locks the database.
- The application refuses to start if `ADMIN_EMAIL` or `ADMIN_PASSWORD` is set, or if the database has data that the demo did not create.

## Container image

The `Dockerfile` builds one image with the API and the console, served from the same address. The final stage has only the Java runtime and the application, which runs as an unprivileged user. To try the demo with it, using the database of `compose.yaml`:

```bash
docker compose up -d
docker build -t routeops .
docker run --rm --network host -e SPRING_PROFILES_ACTIVE=demo -e JWT_SECRET="$(openssl rand -hex 32)" routeops
```

Then open `http://localhost:8080`. The demo needs an empty database; `--network host` works on Linux, and on Docker Desktop once host networking is enabled. The CI workflow builds this image, starts it with PostgreSQL, checks the console, both demo entries, and the block on user management, and runs the end-to-end tests against it.

## Publish the demo

`render.yaml` describes the demo on [Render](https://render.com), with the database on [Neon](https://neon.tech). Both have a free plan and a region in Virginia, which keeps them close to each other.

1. Create a Neon project for the demo alone, with PostgreSQL 17 in `aws-us-east-1`.
2. In Render, create a Blueprint from this repository. It asks for the three database settings, taken from the direct connection of Neon, not the pooled one:
   - `DB_URL`: `jdbc:postgresql://<host>/<database>?sslmode=require`
   - `DB_USERNAME` and `DB_PASSWORD`: the role and its password

The public demo runs at <https://routeops-8lyw.onrender.com>. After a pause without visits, it took 48 seconds to answer again.

Render generates `JWT_SECRET` and deploys each push to `main` after the CI checks pass. The free plan suspends the application after 15 minutes without visits, so the next visitor waits for it to start. That takes about a minute: the build runs the application once and stores what Java learned from it, which cut the startup from 228 to 52 seconds with 512 MB and a tenth of a CPU. CI repeats this measurement and fails above two minutes. The demo there uses the public OSRM and Nominatim servers. If you publish your own, change `OUTBOUND_USER_AGENT` in `render.yaml` to its address, because those servers require each application to identify itself. Do not keep it awake with a monitoring service: the database would never rest, and would use up its free hours before the end of the month.

## Run tests

```bash
./mvnw test
./mvnw verify
```

`test` runs fast domain unit tests. `verify` also runs endpoint integration tests against an ephemeral, real PostgreSQL container and therefore requires Docker; without it, those tests are skipped and the build still succeeds. The CI workflow executes `verify` on every pull request and push to `main`. There, a skipped integration test fails the build.

### End-to-end tests

`e2e/` drives the console with [Playwright](https://playwright.dev), one browser per person, against the image that goes to production and PostgreSQL:

- An operator plans a route, the driver delivers with a name and a signature, and the recipient sees the result on the tracking link.
- A failed delivery is rescheduled, and the recipient follows the new attempt on the same link.
- A session renews itself when its access is refused, and ends on sign-out.
- A deactivated user loses access.

CI runs them on every pull request. When one fails, the screenshots and a trace of each step are kept for seven days in the `end-to-end` artifact of the run. To run them against an application started with `ADMIN_EMAIL` and `ADMIN_PASSWORD`, and with the console served from the same address:

```bash
cd e2e
npm ci
npx playwright install chromium
E2E_BASE_URL=http://localhost:8080 E2E_ADMIN_EMAIL=admin@example.com E2E_ADMIN_PASSWORD=your-admin-password npm test
```

Set `E2E_CHANNEL` to `chrome` or `msedge` to use an installed browser instead of downloading one. The tests create users and deliveries and do not remove them, so use a disposable database.

## Web console

`web/` holds a React console in Brazilian Portuguese. Screens adapt to the role, while the API remains the authority on permissions and rules.

- **Painel:** the day at a glance, refreshed every 30 seconds: every route on the map, progress, what needs attention, the next arrivals, and one card per route. A card opens the real path on the map and the state of each stop.
- **Planejar:** three steps next to the map. Choose the deliveries, review the suggested order and its arrivals, then pick a free driver and a vehicle that can carry the load.
- **Rotas:** routes grouped by what is left to do, next to the map, progress, and stops of the chosen one. Start, finish, or cancel a route, and record a stop on behalf of the driver.
- **Minha rota:** the only screen of a driver, designed for a phone. It shows one stop at a time, with buttons to open the GPS and to report it as delivered, with who received it and a signature, or not, and any later stop can be taken first.
- **Entregas:** deliveries filtered by situation, next to the details, destination, and proof of delivery of the chosen one. Register, edit, cancel, or reschedule a delivery; its destination is found by address or marked with a click on the map.
- **Motoristas, Veículos:** who and what is available, with today's route of each one.
- **Usuários:** accounts next to the details of the chosen one, for administrators. Create a user, reset a password, or block and restore access.

With the API running on port 8080:

```bash
cd web
npm install
npm run dev
```

Open <http://localhost:5173>. The development server proxies `/api` to the API, so no CORS configuration is needed. Serving the production build (`npm run build`) from another origin would still need one.

The vehicle illustrations are original work, modelled in code with [three.js](https://threejs.org), which is only a development dependency. To change them, edit `web/illustrations/vehicles.js`, open the page below with the development server running, and save the result in `web/src/assets/vehicles/`:

| Image         | Address                                                             |
| ------------- | ------------------------------------------------------------------- |
| `van.webp`    | `/illustrations/index.html?object=van&w=480&h=300&view=4.6&n=60`    |
| `pickup.webp` | `/illustrations/index.html?object=pickup&w=480&h=300&view=4.6&n=60` |
| `truck.webp`  | `/illustrations/index.html?object=truck&w=480&h=300&view=4.9&n=60`  |

Map images come from OpenStreetMap, so the browser needs internet access for them and sends those requests to its servers. Their public tile service suits development; a production deployment should review its usage policy or use another provider. Solid lines follow the streets; dashed lines are straight, shown while the routing server has no answer.

To register a driver, an administrator creates a user with the driver role under **Usuários** and selects that user under **Motoristas**. Operators cannot list users, so they enter the user ID instead. The access token is kept in `sessionStorage`, and a new tab gets its own with the session cookie.

The recipient follows a delivery at `/rastreio/{code}`, without signing in. An operator copies the link under **Entregas** and sends it, since the system keeps no contact of the recipient.

## Authentication

Exchange an email and password for a bearer token, then send it in the `Authorization` header:

```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-admin-password"}'
```

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 600
}
```

Access tokens last 10 minutes by default (`JWT_ACCESS_TOKEN_TTL`). Login also sets the `routeops_session` cookie, which `POST /api/v1/auth/refresh` exchanges for a new access token:

- A session ends after 7 days without use (`SESSION_IDLE_TIMEOUT`) or 30 days in total (`SESSION_LIFETIME`).
- The cookie is `HttpOnly`, `Secure`, and `SameSite=Strict`, so page scripts cannot read it and other sites cannot use it. The database keeps only its hash. Without HTTPS, browsers accept it on `localhost` only; `SESSION_SECURE_COOKIE=false` lifts that for a development network.
- Each refresh replaces the cookie. If a replaced one comes back after 30 seconds, it may have been copied, so the whole session ends. The 30 seconds let two tabs refresh together.
- Logging out ends the session. Deactivating a user or resetting their password ends all of their sessions, and changing your own password ends the others.

Access tokens are not checked against the database on each request, so one already issued keeps working until it expires, about 10 minutes at most after its session ends (validation tolerates one minute of clock difference). The public demo has no refresh: its tokens last one hour, because the cookie belongs to the whole browser and would mix visitors who open a different role in each tab.

The first administrator is created at startup from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, and only while there are no users; administrators create everyone else. Passwords need at least 12 characters and at most 72 bytes.

After five failed logins for the same email and address, or fifty from the same address, login answers `429 Too Many Requests` with a `Retry-After` header until the 15-minute window ends. A locked account is only locked for that address, so an attacker cannot lock someone else out from elsewhere. Counters live in memory, so they reset on restart and each instance counts on its own. Behind a proxy, enable forwarded headers (`server.forward-headers-strategy`), or every client shares one address.

Administrators cannot deactivate themselves, so at least one active administrator always remains.

Requests without a valid token receive `401`, and requests whose role is not allowed receive `403`. Health, info, Swagger UI, and OpenAPI endpoints are public.

## API endpoints

All dates are represented in UTC using ISO 8601.

| Method  | Path                                | Purpose                                                  | Roles                         |
| ------- | ----------------------------------- | -------------------------------------------------------- | ----------------------------- |
| `POST`  | `/api/v1/auth/login`                | Open a session and obtain an access token                | Public                        |
| `POST`  | `/api/v1/auth/refresh`              | Obtain a new access token with the session cookie        | Session cookie                |
| `POST`  | `/api/v1/auth/logout`               | End the session of the cookie                            | Session cookie                |
| `POST`  | `/api/v1/auth/logout-others`        | End your sessions on other devices                       | Any authenticated user        |
| `GET`   | `/api/v1/demo`                      | Tell whether this is the public demonstration            | Public                        |
| `POST`  | `/api/v1/demo/sessions`             | Sign in without a password; exists only in the `demo` profile | Public                   |
| `POST`  | `/api/v1/users`                     | Create a user                                            | `ADMIN`                       |
| `GET`   | `/api/v1/users?role=DRIVER`         | List users, optionally by role                           | `ADMIN`                       |
| `POST`  | `/api/v1/users/{id}/deactivate`     | Block a user from logging in (`/activate` reverses it)   | `ADMIN`                       |
| `PUT`   | `/api/v1/users/{id}/password`       | Replace a user's password                                | `ADMIN`                       |
| `PUT`   | `/api/v1/users/me/password`         | Change your own password                                 | Any authenticated user        |
| `POST`  | `/api/v1/drivers`                   | Register a driver for a user with the `DRIVER` role      | `ADMIN`, `OPERATOR`           |
| `GET`   | `/api/v1/drivers`, `/{id}`          | List drivers or retrieve one                             | `ADMIN`, `OPERATOR`           |
| `POST`  | `/api/v1/vehicles`                  | Register a vehicle                                       | `ADMIN`, `OPERATOR`           |
| `GET`   | `/api/v1/vehicles`, `/{id}`         | List vehicles or retrieve one                            | `ADMIN`, `OPERATOR`           |
| `POST`  | `/api/v1/route-plans`               | Create a route plan                                      | `ADMIN`, `OPERATOR`           |
| `GET`   | `/api/v1/route-plans`, `/{id}`      | List route plans or retrieve one                         | `ADMIN`, `OPERATOR`, `DRIVER` |
| `GET`   | `/api/v1/route-plans/{id}/deliveries` | List the deliveries of a plan in stop order            | `ADMIN`, `OPERATOR`, `DRIVER` |
| `GET`   | `/api/v1/dashboard?date=`           | Routes of a day with the progress of each stop           | `ADMIN`, `OPERATOR`           |
| `GET`   | `/api/v1/addresses?query=`          | Coordinates of an address, up to five matches            | `ADMIN`, `OPERATOR`           |
| `GET`   | `/api/v1/depot`                     | Depot where routes start                                 | Any authenticated user        |
| `POST`  | `/api/v1/deliveries`                | Create a delivery                                        | `ADMIN`, `OPERATOR`           |
| `GET`   | `/api/v1/deliveries?page=0&size=20` | List deliveries (maximum page size: 100)                 | `ADMIN`, `OPERATOR`, `DRIVER` |
| `GET`   | `/api/v1/deliveries/{id}`           | Retrieve a delivery                                      | `ADMIN`, `OPERATOR`, `DRIVER` |
| `PUT`   | `/api/v1/deliveries/{id}`           | Replace the details of a `CREATED` delivery              | `ADMIN`, `OPERATOR`           |
| `PATCH` | `/api/v1/deliveries/{id}/status`    | Move to `IN_TRANSIT`                                     | `ADMIN`, `OPERATOR`, `DRIVER` |
| `POST`  | `/api/v1/deliveries/{id}/deliver`   | Complete a delivery with its proof                       | `ADMIN`, `OPERATOR`, `DRIVER` |
| `POST`  | `/api/v1/deliveries/{id}/tracking-link` | Get the code of the public tracking link             | `ADMIN`, `OPERATOR`           |
| `GET`   | `/api/v1/tracking/{code}`           | Follow a delivery with its code                          | Public                        |
| `POST`  | `/api/v1/deliveries/{id}/fail`      | Record a failed attempt with its reason                  | `ADMIN`, `OPERATOR`, `DRIVER` |
| `POST`  | `/api/v1/deliveries/{id}/reschedule` | Create a new attempt for a failed delivery              | `ADMIN`, `OPERATOR`           |
| `POST`  | `/api/v1/deliveries/{id}/cancel`    | Cancel a non-terminal delivery                           | `ADMIN`, `OPERATOR`           |

A `DRIVER` only reaches deliveries and route plans assigned to them; any other ID answers `404`, so drivers cannot discover what else exists.

## Route plans

A route plan assigns deliveries to a driver and a vehicle for a date. The order of `deliveryIds` is the stop order:

```json
{
  "driverId": "6f1c1f0e-2f6e-4b7e-9a51-0d3a5b7c9e11",
  "vehicleId": "0b7d2c34-8e1a-4c59-b6f2-7a9e3d1c5f22",
  "plannedDate": "2026-11-05",
  "deliveryIds": ["3a2f9c10-5d7b-4e8a-9c31-1b6d4f8a2e33", "9c4e7b21-1f3a-4d6c-8e52-6a2c9d0b7f44"]
}
```

Creating a plan moves its deliveries from `CREATED` to `PLANNED` in one transaction: if any delivery cannot be planned, nothing changes. A delivery belongs to at most one active plan.

A plan is refused with `409 Conflict` when the load exceeds the vehicle capacity, when a delivery would arrive after its window ends, or when the driver or the vehicle already has an open plan on that date. The response includes the predicted distance and the arrival time of each stop, which are stored with the plan.

Plans follow this lifecycle:

```text
PLANNED → IN_PROGRESS → COMPLETED
   ↘
     CANCELLED
```

- `POST /api/v1/route-plans/{id}/start` moves the plan's planned deliveries to `IN_TRANSIT`. Allowed for `ADMIN`, `OPERATOR`, and the plan's own driver.
- `POST /api/v1/route-plans/{id}/complete` requires every delivery to be `DELIVERED`, `FAILED`, or `CANCELLED`. Allowed for the same roles.
- `POST /api/v1/route-plans/{id}/cancel` is allowed for `ADMIN` and `OPERATOR` before the plan starts and while no delivery is in transit. It returns `PLANNED` deliveries to `CREATED`, so they can join another plan, and keeps the stops as history. The previous driver loses access to them.

Plans cannot be edited; cancel and recreate one to change it. Conflicts answer `409 Conflict`.

### Schedule and stop order

Every route leaves the depot already loaded and does not include the return. Arrival times come from the travel time between stops, a service time per stop, and the delivery windows: a vehicle that arrives early waits for the window to open.

Two endpoints calculate without saving anything, for up to 50 `deliveryIds` in the body:

- `POST /api/v1/route-plans/estimates` returns the distance, load, and arrival of each stop for the received order, marking the late ones.
- `POST /api/v1/route-plans/route-suggestions` returns a suggested order with the distance of both orders.
- `POST /api/v1/route-plans/paths` returns the path to draw on a map, as latitude and longitude pairs; `GET /api/v1/route-plans/{id}/path` does the same for an existing plan.

The suggestion serves high priorities first, then normal, then low. Within each priority, avoiding late arrivals matters more than shortening the route, so a suggestion can be longer than the original order. The search is a heuristic (nearest neighbor and earliest deadline, improved by reversing and moving stops), so it does not guarantee the best order.

The planning settings are environment variables:

| Variable                                             | Default                          | Meaning                                       |
| ---------------------------------------------------- | -------------------------------- | --------------------------------------------- |
| `DEPOT_NAME`, `DEPOT_LATITUDE`, `DEPOT_LONGITUDE`    | `CD Contagem`, -19.9530, -44.0150 | Where routes start                           |
| `PLANNING_DEPARTURE_TIME`                            | `08:00`                          | When routes start                             |
| `PLANNING_AVERAGE_SPEED_KMH`                         | `25`                             | Average speed of the straight-line estimate   |
| `PLANNING_ROAD_FACTOR`                               | `1.3`                            | Multiplies the straight line                  |
| `PLANNING_SERVICE_TIME`                              | `PT10M`                          | Time spent at each stop                       |
| `PLANNING_TIME_ZONE`                                 | `America/Sao_Paulo`              | Defines "today" and which stops are late      |

The list endpoint also accepts optional `status` and `priority` filters, for example `?status=PLANNED&priority=HIGH`.

Example creation request:

```json
{
  "description": "Medical supplies",
  "deliveryAddress": "Santa Efigênia, Belo Horizonte",
  "deliveryLatitude": -19.92,
  "deliveryLongitude": -43.922,
  "priority": "HIGH",
  "weightKg": 120,
  "windowStart": "08:00",
  "windowEnd": "11:00"
}
```

The window is optional and defaults to 08:00–18:00, in the local time of the operation.

Example request to complete a delivery:

```json
{
  "receivedBy": "Helena Souza",
  "signature": "M40 82L52 40L60 30M90 60L120 72"
}
```

The allowed progression is:

```text
CREATED → PLANNED → IN_TRANSIT → DELIVERED
                               ↘ FAILED
```

`CREATED`, `PLANNED`, and `IN_TRANSIT` can also become `CANCELLED`. `DELIVERED`, `FAILED`, and `CANCELLED` are terminal. Only a route plan moves a delivery to `PLANNED`; asking for it directly answers `409 Conflict`.

`DELIVERED` needs a proof: the name of who received it and, optionally, a signature. Its strokes are kept as an SVG path of straight lines in a 300 by 120 box, which takes a few kilobytes and needs no file storage; the API refuses anything else. Deliveries completed before the proof existed have none.

A failure needs a reason: `RECIPIENT_ABSENT`, `REFUSED`, `ADDRESS_NOT_FOUND`, or `OTHER`. Rescheduling creates a new delivery with the same details and links it through `rescheduledAs`, so the original route keeps its real outcome.

### Public tracking link

- The code has 128 random bits and is unrelated to the delivery ID. Asking for the link again returns the same code.
- The page shows the description, the situation, an expected time range, and how many stops come first. A link can be forwarded, so it never shows the address, the driver, other deliveries, who received it, or the signature. There is no live position, because the system does not use GPS.
- After a failed attempt is rescheduled, the same link follows the new one. It stops working 7 days after the delivery ends, with the same answer as a code that never existed.
- Its responses ask search engines not to index them and browsers not to send the address to other sites.

### Street routing

Distances, times, and paths come from an [OSRM](https://project-osrm.org) server. When it is not configured, does not respond, or has too many calls waiting, the API uses the straight line multiplied by the road factor, at the average speed, and marks the answer with `approximate`. After a failure it waits 30 seconds before trying again.

| Variable                 | Default                                       | Meaning                                                 |
| ------------------------ | --------------------------------------------- | ------------------------------------------------------- |
| `ROUTING_URL`            | empty; the public server in the `dev` profile | OSRM server; empty always uses the straight line        |
| `ROUTING_TRAFFIC_FACTOR` | `1.5`                                         | Multiplies the times of OSRM, which assume free streets |

The [public server](https://map.project-osrm.org/about.html) is a demonstration: it accepts at most one request per second and forbids heavy use. It receives the coordinates of the deliveries, so run your own server for real data. The `OUTBOUND_` variables below also apply here.

### Address search

The API asks a [Nominatim](https://nominatim.org) server for the coordinates of an address, only when the user presses the search button. The browser never calls that server, so every user shares one cache and one rate limit.

| Variable                      | Default                                                    | Meaning                                              |
| ----------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| `GEOCODING_URL`               | empty; the public server in the `dev` profile              | Nominatim server; empty turns the search off         |
| `GEOCODING_COUNTRY_CODES`     | `br`                                                       | Countries accepted in the results                    |
| `OUTBOUND_USER_AGENT`         | `RouteOps/0.1 (+https://github.com/wmsalves/routeops)`     | Identifies the application to external services      |
| `OUTBOUND_TIMEOUT`            | `PT4S`                                                     | Limit to connect, and to receive the response        |
| `OUTBOUND_MINIMUM_INTERVAL`   | `PT1.2S`                                                   | Minimum interval between two calls to a service      |

The [public server](https://operations.osmfoundation.org/policies/nominatim/) accepts at most one request per second for the whole application and forbids autocomplete. The searched text is sent to it, so use your own server for real customer addresses. The cache and the rate limit live in memory and count per instance.

### Metrics

`GET /actuator/prometheus` answers in the Prometheus format to whoever sends `METRICS_TOKEN` as a bearer token. The endpoint stays closed while the token is not set. User tokens do not open it, not even an administrator's, and the metrics token opens nothing else.

| Metric                                | Labels                | What it tells                                                       |
| ------------------------------------- | --------------------- | ------------------------------------------------------------------- |
| `routeops_deliveries_finished_total`  | `outcome`, `reason`   | Deliveries completed, failed by reason, and cancelled               |
| `routeops_deliveries_delay_seconds`   |                       | How late each delivery was, compared with its plan                  |
| `routeops_routes_planned_total`       |                       | Routes created; `routeops_routes_planned_stops_total` has the stops |
| `routeops_outbound_calls_seconds`     | `service`, `outcome`  | Calls to the routing and address servers, and how many failed       |
| `routeops_outbound_skipped_total`     | `service`, `reason`   | Calls not made because the queue was full or after a failure        |
| `http_server_requests_seconds`        | `uri`, `status`, ...  | Response time; refused logins are `401` and `429` on the login path |

Labels never carry identifiers, addresses, or names. Counters start from zero when the application restarts, and in the demo they include the seeded deliveries. To collect them:

```yaml
scrape_configs:
  - job_name: routeops
    metrics_path: /actuator/prometheus
    authorization:
      credentials_file: /etc/prometheus/routeops-token
    static_configs:
      - targets: ["localhost:8080"]
```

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
- Delivery details are editable only until the delivery joins a plan, because weight, address, and window were used to validate the load and calculate the schedule.
- A failed delivery is terminal and a retry is a new delivery, instead of reopening the first one, so past routes and their numbers never change.
- Creating a plan locks the driver and vehicle rows, always in that order, so two simultaneous requests cannot book the same schedule. A partial unique index would also work in PostgreSQL, but the H2 database of the dev profile does not support it.
- External services sit behind ports. Routing always has an answer, because an estimate is better than no planning, while address search reports that it is unavailable, because a guessed location would be wrong.
- Creating a plan asks the routing server before opening the transaction, so a slow answer does not hold a connection or the row locks, and then checks that the deliveries did not change.
- Optimistic locking uses a JPA `@Version` column instead of database locks, since conflicts are rare and requests should not wait on each other.
- JWTs are self-issued and signed with HS256 because one application both issues and validates them; an external identity provider or asymmetric keys can replace this when other services need to validate tokens.
- `JWT_SECRET` has no default, so a deployment that forgets it fails at startup instead of signing tokens with a publicly known key.
- Login compares against a placeholder hash for unknown emails, so response time and error messages do not reveal which emails exist.
- The demo profile records the day of its data in a table created by a migration of its own, so a database without that record is never erased, and the default profile refuses to run on a demo database.
- The API serves the console in the image, so the browser sees a single origin and needs no CORS. Only the console files and screens are public; any address under `/api` without a rule of its own still requires a token.
- Local Compose defaults are development-only values, not production secrets; every value can be overridden through environment variables.

## Roadmap

1. Add request idempotency.
2. Introduce RabbitMQ, Kafka, or Redis only when concrete requirements justify them.

## License

[MIT](LICENSE)
