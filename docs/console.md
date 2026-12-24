# Web console

`web/` holds a React console in Brazilian Portuguese. Screens adapt to the role, while the API remains the authority on permissions and rules.

On a computer, a narrow rail of labeled icons shows every screen. On a phone, a bar at the bottom holds **Painel**, **Rotas**, **Planejar**, **Entregas**, and **Mais**, which opens **Motoristas**, **Veículos**, and, for administrators, **Usuários**. A driver has a single screen and no menu. Yellow and orange tags always mean urgent or late, and every state is written, never told by color alone.

- **Painel:** the day at a glance, refreshed every 30 seconds: one timeline per driver, with the most delayed first. Each stop sits at its planned time: stops too close to share a line stack below each other, and a stop without a planned time is listed under the line. A hatched band runs from the first late stop to the line that marks the current time. A failed stop that nobody rescheduled is counted next to the name of the driver. Below come the deliveries without a route, urgent and earliest limit first, next to the map. A driver's line opens the real path on the map and the state of each stop. A late stop carries the same badge here, in **Rotas**, on the map, and on the driver's screen.
- **Planejar:** three steps next to the map. Choose the deliveries, review the suggested order and its arrivals, then pick a free driver and a vehicle that can carry the load.
- **Rotas:** routes grouped by what is left to do, next to the progress, stops, and map of the chosen one. Start, finish, or cancel a route, and record a stop on behalf of the driver.
- **Minha rota:** the only screen of a driver, designed for a phone. A strip shows the state of every stop of the route. Below it comes one stop at a time, with buttons to open the GPS and to report it as delivered, with who received it and a signature, or not, with the reason. Both ask for a confirmation, because a closed stop cannot be reopened. Any later stop can be taken first. A report without an answer in 15 seconds asks the driver to try again, and trying again shows what was recorded instead of recording it twice.
- **Entregas:** deliveries filtered by situation, each with its situation in words and the latest time to receive it, next to the details, destination, and proof of delivery of the chosen one. Register, edit, cancel, or reschedule a delivery; its destination is found by address or marked with a click on the map.
- **Motoristas, Veículos:** a list of who and what is available, with today's route of each one.
- **Usuários:** accounts next to the details of the chosen one, for administrators. Create a user, reset a password, or block and restore access.

When something fails to load, the screen says why in plain words and offers to try again in place. An empty list offers to register the first item or to clear the filter. The recipient's page tells a link that does not work from a lost connection.

Map images come from OpenStreetMap, so the browser needs internet access for them and sends those requests to its servers. Their public tile service suits development; a production deployment should review its usage policy or use another provider. Solid lines follow the streets; dashed lines are straight, shown while the routing server has no answer.

To register a driver, an administrator creates a user with the driver role under **Usuários** and selects that user under **Motoristas**. Operators cannot list users, so they enter the user ID instead. The access token is kept in `sessionStorage`, and a new tab gets its own with the session cookie.

The recipient follows a delivery at `/rastreio/{code}`, without signing in. An operator copies the link under **Entregas** and sends it, since the system keeps no contact of the recipient.
