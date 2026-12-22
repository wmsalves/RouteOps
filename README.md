# RouteOps

Delivery operations from the plan to the doorstep: operators plan routes on a map, drivers report each stop on the phone, and recipients follow the delivery with a link.

**[Open the live demo](https://routeops-8lyw.onrender.com)**, no account needed. It runs on a free plan that sleeps without visits, so the first answer can take a minute or more. The console is in Brazilian Portuguese.

![An operator plans a route, a driver delivers with a signature, and the recipient sees the result](docs/demo.gif)

RouteOps is a portfolio project with a Java 25 and Spring Boot API, a React console, and PostgreSQL. All the data shown is fictional.

## What it does

- **Plans routes:** builds a route from the waiting deliveries, suggests a better stop order, and predicts each arrival, following the streets.
- **Enforces the rules:** a vehicle is never overloaded, a delivery is not planned after its window ends, and a driver or vehicle never has two open routes on the same date, even with simultaneous requests.
- **Follows the day:** shows every route on one map, with delays and failures first.
- **Proves the delivery:** records who received it, with a signature, or the reason it failed. A failed delivery can be rescheduled without losing its history.
- **Informs the recipient:** a public link shows the situation and the expected time, but never the address or the driver.
- **Controls access:** administrator, operator, and driver roles, with sessions that renew themselves and can be ended from another device.

## Engineering highlights

- **Works without its external services.** When the street routing server does not answer, planning continues with an estimate and says so on the screen.
- **Tested at every level.** Domain tests, integration tests against a real PostgreSQL, and end-to-end tests in a browser against the image that goes to production. In CI, a skipped integration test fails the build.
- **Fits a small server.** The image uses about 200 MB of memory. A startup cache cut its start from 228 to 52 seconds with a tenth of a CPU, and CI measures it on every change.
- **Can be observed.** Prometheus metrics cover deliveries, delays, and external calls, behind a token of their own and without personal data.
- **Keeps secrets out.** CI scans the whole history for secrets, and the application refuses to start without a signing key.

The [technical decisions](docs/decisions.md) explain the reasons and the trade-offs.

## Architecture

One Spring Boot application and one Maven module, a modular monolith by choice. Each package is a module with its own domain, application, and infrastructure layers where it needs them:

```text
com.wmsalves.routeops
├── deliveries    # Delivery lifecycle, failures, and proof
├── planning      # Route plans, schedule, stop order, and daily overview
├── fleet         # Drivers and vehicles
├── tracking      # Public link of the recipient
├── identity      # Users, login, sessions, and access rules
├── geocoding     # Address search
├── metrics       # Numbers of the operation, for Prometheus
├── demo          # Fictional data, only in the dev and demo profiles
└── shared        # Configuration, errors, and outbound calls
```

The domain does not depend on JPA or HTTP, and JPA entities never cross the API boundary.

| Part       | Technology                                                                     |
| ---------- | ------------------------------------------------------------------------------ |
| API        | Java 25, Spring Boot 3.5, Spring Security, Spring Data JPA, Flyway, PostgreSQL |
| Console    | React, TypeScript, Vite, Leaflet with OpenStreetMap                            |
| Tests      | JUnit 5, Mockito, Testcontainers, Vitest, Playwright                           |
| Delivery   | Docker, GitHub Actions, Render, Neon                                           |

## Run it

With Java 25 and Node.js 24, and nothing else to install or configure:

```bash
./mvnw spring-boot:run -Pdev
```

```bash
cd web
npm install
npm run dev
```

On Windows PowerShell, the first command is `./mvnw.cmd spring-boot:run "-Pdev"`. Open <http://localhost:5173> and sign in as `operador@routeops.local`, with the password `routeops-dev-password`. The [running guide](docs/running.md) has the other users, PostgreSQL, the container image, and the settings.

## Test it

```bash
./mvnw test      # fast tests
./mvnw verify    # also the integration tests, which need Docker
cd web && npm test
```

Without Docker, `verify` skips the integration tests and still succeeds. CI runs everything on every pull request and push to `main`, including the [end-to-end tests](docs/running.md#end-to-end-tests).

## Documentation

- [Running and operating](docs/running.md): local setup, tests, demo, publishing, settings, and metrics
- [API](docs/api.md): authentication, endpoints, and lifecycle rules
- [Web console](docs/console.md): what each screen does
- [Technical decisions](docs/decisions.md)

## Roadmap

1. Add request idempotency.
2. Introduce RabbitMQ, Kafka, or Redis only when concrete requirements justify them.

## License

[MIT](LICENSE)
