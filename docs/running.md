# Running and operating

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

## Work on the web console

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

## End-to-end tests

`e2e/` drives the console with [Playwright](https://playwright.dev), one browser per person, against the image that goes to production and PostgreSQL:

- An operator plans a route, the driver delivers with a name and a signature, and the recipient sees the result on the tracking link.
- A failed delivery is rescheduled, and the recipient follows the new attempt on the same link.
- A driver without connection sees the error next to the button, and trying again never records a stop twice.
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

The public demo runs at <https://routeops-8lyw.onrender.com>. After a pause without visits, the first answer usually takes about a minute, and sometimes longer.

Render generates `JWT_SECRET` and deploys each push to `main` after the CI checks pass. The free plan suspends the application after 15 minutes without visits, so the next visitor waits for it to start. That takes about a minute: the build runs the application once and stores what Java learned from it, which cut the startup from 228 to 52 seconds with 512 MB and a tenth of a CPU. CI repeats this measurement and fails above two minutes. The demo there uses the public OSRM and Nominatim servers. If you publish your own, change `OUTBOUND_USER_AGENT` in `render.yaml` to its address, because those servers require each application to identify itself. Do not keep it awake with a monitoring service: the database would never rest, and would use up its free hours before the end of the month.

## Planning settings

The planning settings are environment variables:

| Variable                                             | Default                          | Meaning                                       |
| ---------------------------------------------------- | -------------------------------- | --------------------------------------------- |
| `DEPOT_NAME`, `DEPOT_LATITUDE`, `DEPOT_LONGITUDE`    | `CD Contagem`, -19.9530, -44.0150 | Where routes start                           |
| `PLANNING_DEPARTURE_TIME`                            | `08:00`                          | When routes start                             |
| `PLANNING_AVERAGE_SPEED_KMH`                         | `25`                             | Average speed of the straight-line estimate   |
| `PLANNING_ROAD_FACTOR`                               | `1.3`                            | Multiplies the straight line                  |
| `PLANNING_SERVICE_TIME`                              | `PT10M`                          | Time spent at each stop                       |
| `PLANNING_TIME_ZONE`                                 | `America/Sao_Paulo`              | Defines "today" and which stops are late      |

## Street routing

Distances, times, and paths come from an [OSRM](https://project-osrm.org) server. When it is not configured, does not respond, or has too many calls waiting, the API uses the straight line multiplied by the road factor, at the average speed, and marks the answer with `approximate`. After a failure it waits 30 seconds before trying again.

| Variable                 | Default                                       | Meaning                                                 |
| ------------------------ | --------------------------------------------- | ------------------------------------------------------- |
| `ROUTING_URL`            | empty; the public server in the `dev` profile | OSRM server; empty always uses the straight line        |
| `ROUTING_TRAFFIC_FACTOR` | `1.5`                                         | Multiplies the times of OSRM, which assume free streets |

The [public server](https://map.project-osrm.org/about.html) is a demonstration: it accepts at most one request per second and forbids heavy use. It receives the coordinates of the deliveries, so run your own server for real data. The `OUTBOUND_` variables below also apply here.

## Address search

The API asks a [Nominatim](https://nominatim.org) server for the coordinates of an address, only when the user presses the search button. The browser never calls that server, so every user shares one cache and one rate limit.

| Variable                      | Default                                                    | Meaning                                              |
| ----------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| `GEOCODING_URL`               | empty; the public server in the `dev` profile              | Nominatim server; empty turns the search off         |
| `GEOCODING_COUNTRY_CODES`     | `br`                                                       | Countries accepted in the results                    |
| `OUTBOUND_USER_AGENT`         | `RouteOps/0.1 (+https://github.com/wmsalves/routeops)`     | Identifies the application to external services      |
| `OUTBOUND_TIMEOUT`            | `PT4S`                                                     | Limit to connect, and to receive the response        |
| `OUTBOUND_MINIMUM_INTERVAL`   | `PT1.2S`                                                   | Minimum interval between two calls to a service      |

The [public server](https://operations.osmfoundation.org/policies/nominatim/) accepts at most one request per second for the whole application and forbids autocomplete. The searched text is sent to it, so use your own server for real customer addresses. The cache and the rate limit live in memory and count per instance.

## Metrics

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
