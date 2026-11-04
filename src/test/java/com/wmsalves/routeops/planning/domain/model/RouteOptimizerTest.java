package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.planning.domain.model.RouteOptimizer.Point;
import com.wmsalves.routeops.planning.domain.model.RouteOptimizer.Stop;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class RouteOptimizerTest {

    @Test
    void shouldMeasureAKnownDistance() {
        // Um grau de latitude mede cerca de 111,19 km.
        Stop stop = stop(0, 0, 1, 0, DeliveryPriority.NORMAL);

        assertThat(RouteOptimizer.distanceKm(List.of(stop))).isCloseTo(111.19, within(0.01));
    }

    @Test
    void shouldVisitStopsAlongALineInOrder() {
        Stop first = stop(0, 0.0, 0, 0.1, DeliveryPriority.NORMAL);
        Stop second = stop(0, 0.2, 0, 0.3, DeliveryPriority.NORMAL);
        Stop third = stop(0, 0.4, 0, 0.5, DeliveryPriority.NORMAL);

        List<Stop> route = RouteOptimizer.optimize(List.of(third, first, second));

        assertThat(route).containsExactly(first, second, third);
    }

    @Test
    void shouldServeHigherPrioritiesFirstEvenIfLonger() {
        Stop nearLow = stop(0, 0.0, 0, 0.1, DeliveryPriority.LOW);
        Stop normal = stop(5, 5.0, 5, 5.1, DeliveryPriority.NORMAL);
        Stop farHigh = stop(10, 10.0, 10, 10.1, DeliveryPriority.HIGH);

        List<Stop> route = RouteOptimizer.optimize(List.of(nearLow, normal, farHigh));

        assertThat(route).containsExactly(farHigh, normal, nearLow);
    }

    @Test
    void shouldHandleASingleStop() {
        Stop only = stop(0, 0, 1, 1, DeliveryPriority.HIGH);

        assertThat(RouteOptimizer.optimize(List.of(only))).containsExactly(only);
    }

    @Test
    void shouldBeDeterministicAndKeepEveryStop() {
        List<Stop> stops = randomStops(new Random(7), 20);

        List<Stop> route = RouteOptimizer.optimize(stops);

        assertThat(route).containsExactlyInAnyOrderElementsOf(stops);
        assertThat(RouteOptimizer.optimize(stops)).isEqualTo(route);
    }

    @Test
    void shouldNeverBeLongerThanTheInputWithinASinglePriority() {
        Random random = new Random(42);
        for (int attempt = 0; attempt < 50; attempt++) {
            List<Stop> stops = new ArrayList<>();
            int count = 2 + random.nextInt(14);
            for (int index = 0; index < count; index++) {
                stops.add(randomStop(random, DeliveryPriority.NORMAL));
            }

            double optimized = RouteOptimizer.distanceKm(RouteOptimizer.optimize(stops));

            assertThat(optimized).isLessThanOrEqualTo(RouteOptimizer.distanceKm(stops) + 1e-6);
        }
    }

    @Test
    void shouldStayCloseToTheBestOrderOnSmallRoutes() {
        Random random = new Random(11);
        for (int attempt = 0; attempt < 30; attempt++) {
            List<Stop> stops = new ArrayList<>();
            for (int index = 0; index < 6; index++) {
                stops.add(randomStop(random, DeliveryPriority.NORMAL));
            }

            double optimized = RouteOptimizer.distanceKm(RouteOptimizer.optimize(stops));

            assertThat(optimized).isLessThanOrEqualTo(bruteForceBest(stops) * 1.15);
        }
    }

    @Test
    void shouldHandleTheLargestAllowedRouteQuickly() {
        List<Stop> stops = randomStops(new Random(3), 50);

        long start = System.nanoTime();
        RouteOptimizer.optimize(stops);
        long elapsedMillis = (System.nanoTime() - start) / 1_000_000;

        assertThat(elapsedMillis).isLessThan(5_000);
    }

    private static double bruteForceBest(List<Stop> stops) {
        return permutations(stops).stream().mapToDouble(RouteOptimizer::distanceKm).min().orElseThrow();
    }

    private static List<List<Stop>> permutations(List<Stop> stops) {
        if (stops.isEmpty()) {
            return List.of(List.of());
        }
        List<List<Stop>> result = new ArrayList<>();
        for (Stop stop : stops) {
            List<Stop> rest = new ArrayList<>(stops);
            rest.remove(stop);
            for (List<Stop> permutation : permutations(rest)) {
                List<Stop> order = new ArrayList<>();
                order.add(stop);
                order.addAll(permutation);
                result.add(order);
            }
        }
        return result;
    }

    private static List<Stop> randomStops(Random random, int count) {
        List<Stop> stops = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            DeliveryPriority priority = DeliveryPriority.values()[random.nextInt(DeliveryPriority.values().length)];
            stops.add(randomStop(random, priority));
        }
        return stops;
    }

    private static Stop randomStop(Random random, DeliveryPriority priority) {
        return stop(-23 - random.nextDouble(), -46 - random.nextDouble(), -23 - random.nextDouble(),
                -46 - random.nextDouble(), priority);
    }

    private static Stop stop(double pickupLatitude, double pickupLongitude, double dropoffLatitude,
                             double dropoffLongitude, DeliveryPriority priority) {
        return new Stop(UUID.randomUUID(), new Point(pickupLatitude, pickupLongitude),
                new Point(dropoffLatitude, dropoffLongitude), priority);
    }
}
