# API

Swagger UI is at `/swagger-ui.html` and the OpenAPI document at `/v3/api-docs`. This page explains the rules behind the endpoints.

## Authentication

Exchange an email and password for a bearer token, then send it in the `Authorization` header:

```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-admin-password"}'
```

```json
{
  "accessToken": "<token>",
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

## Endpoints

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

Each entry in a plan's `stops` has its `plannedArrival` and whether it is `late`: still open more than 15 minutes after that time, the same rule the dashboard uses.

Every route leaves the depot already loaded and does not include the return. Arrival times come from the travel time between stops, a service time per stop, and the delivery windows: a vehicle that arrives early waits for the window to open.

Three endpoints calculate without saving anything, for up to 50 `deliveryIds` in the body:

- `POST /api/v1/route-plans/estimates` returns the distance, load, and arrival of each stop for the received order, marking the late ones.
- `POST /api/v1/route-plans/route-suggestions` returns a suggested order with the distance of both orders.
- `POST /api/v1/route-plans/paths` returns the path to draw on a map, as latitude and longitude pairs; `GET /api/v1/route-plans/{id}/path` does the same for an existing plan.

The suggestion serves high priorities first, then normal, then low. Within each priority, avoiding late arrivals matters more than shortening the route, so a suggestion can be longer than the original order. The search is a heuristic (nearest neighbor and earliest deadline, improved by reversing and moving stops), so it does not guarantee the best order.

## Deliveries

`GET /api/v1/deliveries` accepts optional `status` and `priority` filters, for example `?status=PLANNED&priority=HIGH`.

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

## Public tracking link

- The code has 128 random bits and is unrelated to the delivery ID. Asking for the link again returns the same code.
- The page shows the description, the situation, an expected time range, and how many stops come first. A link can be forwarded, so it never shows the address, the driver, other deliveries, who received it, or the signature. There is no live position, because the system does not use GPS.
- After a failed attempt is rescheduled, the same link follows the new one. It stops working 7 days after the delivery ends, with the same answer as a code that never existed.
- Its responses ask search engines not to index them and browsers not to send the address to other sites.

## Concurrency

Every delivery response includes a `version`, which increases with each change. `PUT` requires the `version` the client last read, in the same body as the fields being replaced, and answers `409 Conflict` if the delivery has changed since then. Status changes and cancellation do not take a version because the lifecycle rules already guard them; if two of them race, the losing request also receives `409 Conflict`.

## Errors

Errors use `application/problem+json` following RFC 7807 / RFC 9457 Problem Details, with field-level validation errors under the `errors` property.
