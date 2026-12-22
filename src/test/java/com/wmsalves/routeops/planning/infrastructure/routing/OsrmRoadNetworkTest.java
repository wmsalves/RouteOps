package com.wmsalves.routeops.planning.infrastructure.routing;

import com.sun.net.httpserver.HttpServer;
import com.wmsalves.routeops.planning.application.RoadNetwork.RoadPath;
import com.wmsalves.routeops.planning.application.RoadNetwork.Travel;
import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.StraightLineTravel;
import com.wmsalves.routeops.planning.domain.model.TravelTable.Leg;
import com.wmsalves.routeops.shared.infrastructure.http.OutboundHttpSettings;
import com.wmsalves.routeops.shared.infrastructure.http.OutboundMeter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class OsrmRoadNetworkTest {

    private static final GeoPoint DEPOT = new GeoPoint(-19.953, -44.015);
    private static final GeoPoint STOP = new GeoPoint(-19.92, -43.922);
    private static final GeoPoint NEARBY = new GeoPoint(-19.94, -43.93);
    private static final String TABLE_OF_THREE = """
            {"code": "Ok",
             "distances": [[0, 12000.5, 9000], [13000, 0, 3000], [9500, 3100, 0]],
             "durations": [[0, 1200, 900], [1260, 0, 300], [960, 320, 0]]}
            """;

    @Test
    void shouldReadTheTableOnceAndApplyTheTrafficFactor() throws Exception {
        try (FakeOsrm osrm = new FakeOsrm(200, TABLE_OF_THREE)) {
            OsrmRoadNetwork network = osrm.network(Clock.systemUTC());

            Travel travel = network.travelBetween(List.of(DEPOT, STOP), List.of(NEARBY));
            Travel withNearby = network.travelBetween(List.of(DEPOT, NEARBY, STOP), List.of());

            assertThat(travel.approximate()).isFalse();
            assertThat(travel.table().between(DEPOT, STOP)).isEqualTo(new Leg(12.0005, 30));
            assertThat(travel.table().between(STOP, DEPOT)).isEqualTo(new Leg(13, 31.5));
            assertThat(withNearby.table().between(STOP, NEARBY)).isEqualTo(new Leg(3, 7.5));
            assertThat(osrm.requests).containsExactly("/table/v1/driving/-44.015000,-19.953000;-43.922000,-19.920000;"
                    + "-43.930000,-19.940000?annotations=duration,distance");
        }
    }

    @Test
    void shouldUseTheStraightLineWhenThereIsNoRoad() throws Exception {
        try (FakeOsrm osrm = new FakeOsrm(200, """
                {"code": "Ok", "distances": [[0, null], [5, 0]], "durations": [[0, null], [5, 0]]}
                """)) {
            Travel travel = osrm.network(Clock.systemUTC()).travelBetween(List.of(DEPOT, STOP), List.of());

            assertThat(travel.approximate()).isTrue();
            assertThat(travel.table()).isEqualTo(new StraightLineTravel(25, 1.3));
        }
    }

    @Test
    void shouldReadThePathWithLatitudeFirst() throws Exception {
        try (FakeOsrm osrm = new FakeOsrm(200, """
                {"code": "Ok", "routes": [{"distance": 1, "geometry": {"type": "LineString",
                 "coordinates": [[-44.015, -19.953], [-43.97, -19.93], [-43.922, -19.92]]}}]}
                """)) {
            OsrmRoadNetwork network = osrm.network(Clock.systemUTC());

            RoadPath path = network.pathThrough(List.of(DEPOT, STOP));
            network.pathThrough(List.of(DEPOT, STOP));

            assertThat(path.approximate()).isFalse();
            assertThat(path.points()).containsExactly(DEPOT, new GeoPoint(-19.93, -43.97), STOP);
            assertThat(osrm.requests).containsExactly(
                    "/route/v1/driving/-44.015000,-19.953000;-43.922000,-19.920000?overview=full&geometries=geojson");
        }
    }

    @Test
    void shouldFallBackWhenTheAnswerDoesNotMatchTheQuestion() throws Exception {
        for (String body : List.of("{\"code\": \"Ok\", \"distances\": [[0]], \"durations\": [[0]]}",
                "{\"code\": \"Ok\", \"routes\": [{}]}", "{\"code\": \"NoRoute\"}", "not json")) {
            try (FakeOsrm table = new FakeOsrm(200, body); FakeOsrm route = new FakeOsrm(200, body)) {
                assertThat(table.network(Clock.systemUTC()).travelBetween(List.of(DEPOT, STOP), List.of())
                        .approximate()).isTrue();
                assertThat(route.network(Clock.systemUTC()).pathThrough(List.of(DEPOT, STOP)).approximate()).isTrue();
            }
        }
    }

    @Test
    void shouldFallBackAndPauseAfterAFailure() throws Exception {
        MovableClock clock = new MovableClock();
        try (FakeOsrm osrm = new FakeOsrm(503, "{}")) {
            OsrmRoadNetwork network = osrm.network(clock);

            assertThat(network.travelBetween(List.of(DEPOT, STOP), List.of()).approximate()).isTrue();
            assertThat(network.pathThrough(List.of(DEPOT, STOP)).points()).containsExactly(DEPOT, STOP);
            assertThat(osrm.requests.size()).isEqualTo(1);
            assertThat(osrm.meters.timer("routeops.outbound.calls", "service", "routing", "outcome", "error").count())
                    .isEqualTo(1);
            assertThat(osrm.meters.counter("routeops.outbound.skipped", "service", "routing", "reason", "paused").count())
                    .isEqualTo(1);

            clock.now = clock.now.plusSeconds(31);
            network.pathThrough(List.of(DEPOT, STOP));
            assertThat(osrm.requests.size()).isEqualTo(2);
        }
    }

    private static final class FakeOsrm implements AutoCloseable {

        private final List<String> requests = new ArrayList<>();
        private final HttpServer server;
        private final MeterRegistry meters = new SimpleMeterRegistry();

        FakeOsrm(int status, String body) throws Exception {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            server.createContext("/", exchange -> {
                requests.add(exchange.getRequestURI().getPath() + "?" + exchange.getRequestURI().getQuery());
                byte[] response = body.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
                exchange.sendResponseHeaders(status, response.length);
                exchange.getResponseBody().write(response);
                exchange.close();
            });
            server.start();
        }

        OsrmRoadNetwork network(Clock clock) {
            OutboundHttpSettings http = new OutboundHttpSettings("RouteOps/test", Duration.ofSeconds(2), Duration.ZERO);
            return new OsrmRoadNetwork(
                    new OsrmClient(http.clientFor("http://localhost:" + server.getAddress().getPort())),
                    new StraightLineRoadNetwork(new StraightLineTravel(25, 1.3)), 1.5, http.newPacer(),
                    new OutboundMeter(meters, "routing"), clock);
        }

        @Override
        public void close() {
            server.stop(0);
        }
    }

    private static final class MovableClock extends Clock {

        private Instant now = Instant.parse("2026-01-10T10:00:00Z");

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }
}
