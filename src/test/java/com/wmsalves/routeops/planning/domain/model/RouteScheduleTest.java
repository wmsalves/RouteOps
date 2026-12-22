package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class RouteScheduleTest {

    /** Um grau de latitude mede cerca de 111,19 km, percorrido aqui em uma hora. */
    private static final RoutingProfile PROFILE = new RoutingProfile(new GeoPoint(0, 0), LocalTime.of(8, 0),
            Duration.ofMinutes(10), new StraightLineTravel(111.195, 1));

    @Test
    void shouldAddTravelAndServiceTimeFromTheDepot() {
        RouteSchedule schedule = RouteSchedule.of(List.of(stop(1, 8, 18), stop(2, 8, 18)), PROFILE);

        assertThat(schedule.distanceKm()).isCloseTo(222.39, within(0.01));
        assertThat(schedule.arrivals().get(0).time()).isEqualTo(LocalTime.of(9, 0));
        assertThat(schedule.arrivals().get(1).time()).isEqualTo(LocalTime.of(10, 10));
        assertThat(schedule.finish()).isEqualTo(LocalTime.of(10, 20));
        assertThat(schedule.hasLateArrival()).isFalse();
    }

    @Test
    void shouldWaitForTheWindowToOpen() {
        RouteSchedule schedule = RouteSchedule.of(List.of(stop(1, 13, 18), stop(2, 8, 18)), PROFILE);

        assertThat(schedule.arrivals().get(0).time()).isEqualTo(LocalTime.of(13, 0));
        assertThat(schedule.arrivals().get(1).time()).isEqualTo(LocalTime.of(14, 10));
    }

    @Test
    void shouldMarkOnlyTheStopThatMissesItsWindow() {
        RouteSchedule schedule = RouteSchedule.of(List.of(stop(1, 8, 18), stop(2, 8, 10), stop(3, 8, 18)), PROFILE);

        assertThat(schedule.arrivals().stream().map(RouteSchedule.Arrival::late).toList())
                .containsExactly(false, true, false);
        assertThat(schedule.hasLateArrival()).isTrue();
    }

    @Test
    void shouldStopTheClockAtTheEndOfTheDay() {
        RouteSchedule schedule = RouteSchedule.of(List.of(stop(40, 8, 18)), PROFILE);

        assertThat(schedule.arrivals().get(0).time()).isEqualTo(LocalTime.of(23, 59));
        assertThat(schedule.hasLateArrival()).isTrue();
    }

    @Test
    void shouldMultiplyTheStraightLineByTheRoadFactor() {
        RoutingProfile winding = new RoutingProfile(new GeoPoint(0, 0), LocalTime.of(8, 0), Duration.ZERO,
                new StraightLineTravel(50, 1.5));

        assertThat(RouteSchedule.of(List.of(stop(1, 8, 18)), winding).distanceKm()).isCloseTo(166.79, within(0.01));
    }

    private static RouteStop stop(double latitude, int windowStartHour, int windowEndHour) {
        return new RouteStop(UUID.randomUUID(), new GeoPoint(latitude, 0), DeliveryPriority.NORMAL, 10,
                LocalTime.of(windowStartHour, 0), LocalTime.of(windowEndHour, 0));
    }
}
