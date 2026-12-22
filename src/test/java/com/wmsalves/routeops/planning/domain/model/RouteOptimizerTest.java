package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class RouteOptimizerTest {

    private static final LocalTime OPEN = LocalTime.of(0, 0);
    private static final LocalTime CLOSE = LocalTime.of(23, 59);
    private static final GeoPoint DEPOT = new GeoPoint(-19.95, -44.01);
    /** Rápido o bastante para nenhuma rota destes testes atrasar por acaso. */
    private static final RoutingProfile FAST =
            new RoutingProfile(DEPOT, LocalTime.of(8, 0), Duration.ZERO, new StraightLineTravel(10_000, 1));

    @Test
    void shouldVisitStopsAlongALineStartingNearTheDepot() {
        RouteStop near = stop(-19.94, DeliveryPriority.NORMAL);
        RouteStop middle = stop(-19.92, DeliveryPriority.NORMAL);
        RouteStop far = stop(-19.90, DeliveryPriority.NORMAL);

        assertThat(RouteOptimizer.optimize(List.of(far, near, middle), FAST)).containsExactly(near, middle, far);
    }

    @Test
    void shouldServeHigherPrioritiesFirstEvenIfLonger() {
        RouteStop nearLow = stop(-19.94, DeliveryPriority.LOW);
        RouteStop normal = stop(-19.92, DeliveryPriority.NORMAL);
        RouteStop farHigh = stop(-19.90, DeliveryPriority.HIGH);

        assertThat(RouteOptimizer.optimize(List.of(nearLow, normal, farHigh), FAST))
                .containsExactly(farHigh, normal, nearLow);
    }

    @Test
    void shouldTakeALongerRouteToArriveBeforeAWindowEnds() {
        RoutingProfile profile = new RoutingProfile(DEPOT, LocalTime.of(8, 0), Duration.ofMinutes(10),
                new StraightLineTravel(25, 1));
        RouteStop near = stop(-19.93, DeliveryPriority.NORMAL);
        RouteStop farAndUrgent = new RouteStop(UUID.randomUUID(), new GeoPoint(-19.87, -44.01),
                DeliveryPriority.NORMAL, 10, OPEN, LocalTime.of(8, 25));

        List<RouteStop> route = RouteOptimizer.optimize(List.of(near, farAndUrgent), profile);

        assertThat(route).containsExactly(farAndUrgent, near);
        assertThat(RouteSchedule.of(route, profile).hasLateArrival()).isFalse();
        assertThat(RouteSchedule.of(List.of(near, farAndUrgent), profile).hasLateArrival()).isTrue();
    }

    @Test
    void shouldRespectOneWayDistances() {
        RouteStop first = stop(-19.94, DeliveryPriority.NORMAL);
        RouteStop second = stop(-19.93, DeliveryPriority.NORMAL);
        TravelTable oneWay = (from, to) ->
                from.equals(first.location()) && to.equals(second.location()) ? new TravelTable.Leg(50, 1)
                        : new TravelTable.Leg(from.equals(DEPOT) && to.equals(second.location()) ? 2 : 1, 1);
        RoutingProfile profile = new RoutingProfile(DEPOT, LocalTime.of(8, 0), Duration.ZERO, oneWay);

        assertThat(RouteOptimizer.optimize(List.of(first, second), profile)).containsExactly(second, first);
    }

    @Test
    void shouldHandleASingleStop() {
        RouteStop only = stop(-19.90, DeliveryPriority.HIGH);

        assertThat(RouteOptimizer.optimize(List.of(only), FAST)).containsExactly(only);
    }

    @Test
    void shouldBeDeterministicAndKeepEveryStop() {
        List<RouteStop> stops = randomStops(new Random(7), 20);

        List<RouteStop> route = RouteOptimizer.optimize(stops, FAST);

        assertThat(route).containsExactlyInAnyOrderElementsOf(stops);
        assertThat(RouteOptimizer.optimize(stops, FAST)).isEqualTo(route);
    }

    @Test
    void shouldNeverBeLongerThanTheInputWithinASinglePriority() {
        Random random = new Random(42);
        for (int attempt = 0; attempt < 50; attempt++) {
            List<RouteStop> stops = new ArrayList<>();
            int count = 2 + random.nextInt(14);
            for (int index = 0; index < count; index++) {
                stops.add(randomStop(random, DeliveryPriority.NORMAL));
            }

            double optimized = distanceKm(RouteOptimizer.optimize(stops, FAST));

            assertThat(optimized).isLessThanOrEqualTo(distanceKm(stops) + 1e-6);
        }
    }

    @Test
    void shouldStayCloseToTheBestOrderOnSmallRoutes() {
        Random random = new Random(11);
        for (int attempt = 0; attempt < 30; attempt++) {
            List<RouteStop> stops = new ArrayList<>();
            for (int index = 0; index < 6; index++) {
                stops.add(randomStop(random, DeliveryPriority.NORMAL));
            }

            double optimized = distanceKm(RouteOptimizer.optimize(stops, FAST));

            assertThat(optimized).isLessThanOrEqualTo(bruteForceBest(stops) * 1.15);
        }
    }

    @Test
    void shouldHandleTheLargestAllowedRouteQuickly() {
        List<RouteStop> stops = randomStops(new Random(3), 50);

        long start = System.nanoTime();
        RouteOptimizer.optimize(stops, FAST);
        long elapsedMillis = (System.nanoTime() - start) / 1_000_000;

        assertThat(elapsedMillis).isLessThan(5_000);
    }

    private static double distanceKm(List<RouteStop> stops) {
        return RouteSchedule.of(stops, FAST).distanceKm();
    }

    private static double bruteForceBest(List<RouteStop> stops) {
        return permutations(stops).stream().mapToDouble(RouteOptimizerTest::distanceKm).min().orElseThrow();
    }

    private static List<List<RouteStop>> permutations(List<RouteStop> stops) {
        if (stops.isEmpty()) {
            return List.of(List.of());
        }
        List<List<RouteStop>> result = new ArrayList<>();
        for (RouteStop stop : stops) {
            List<RouteStop> rest = new ArrayList<>(stops);
            rest.remove(stop);
            for (List<RouteStop> permutation : permutations(rest)) {
                List<RouteStop> order = new ArrayList<>();
                order.add(stop);
                order.addAll(permutation);
                result.add(order);
            }
        }
        return result;
    }

    private static List<RouteStop> randomStops(Random random, int count) {
        List<RouteStop> stops = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            DeliveryPriority priority = DeliveryPriority.values()[random.nextInt(DeliveryPriority.values().length)];
            stops.add(randomStop(random, priority));
        }
        return stops;
    }

    private static RouteStop randomStop(Random random, DeliveryPriority priority) {
        return new RouteStop(UUID.randomUUID(), new GeoPoint(-19.8 - random.nextDouble() * 0.3,
                -43.8 - random.nextDouble() * 0.4), priority, 10, OPEN, CLOSE);
    }

    private static RouteStop stop(double latitude, DeliveryPriority priority) {
        return new RouteStop(UUID.randomUUID(), new GeoPoint(latitude, -44.01), priority, 10, OPEN, CLOSE);
    }
}
