package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class PlannedStopTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 3, 10);
    private static final PlannedStop AT_TEN = new PlannedStop(UUID.randomUUID(), LocalTime.of(10, 0));

    @Test
    void shouldBeLateOnlyAfterTheTolerance() {
        assertThat(AT_TEN.isLate(DeliveryStatus.IN_TRANSIT, TODAY, TODAY.atTime(10, 15))).isFalse();
        assertThat(AT_TEN.isLate(DeliveryStatus.IN_TRANSIT, TODAY, TODAY.atTime(10, 16))).isTrue();
    }

    @Test
    void shouldConsiderTheDayOfThePlan() {
        LocalDateTime noon = TODAY.atTime(12, 0);
        assertThat(AT_TEN.isLate(DeliveryStatus.PLANNED, TODAY.plusDays(1), noon)).isFalse();
        assertThat(AT_TEN.isLate(DeliveryStatus.PLANNED, TODAY.minusDays(1), TODAY.atTime(8, 0))).isTrue();
    }

    @ParameterizedTest
    @EnumSource(value = DeliveryStatus.class, names = {"DELIVERED", "FAILED", "CANCELLED"})
    void shouldNeverBeLateOnceFinished(DeliveryStatus status) {
        assertThat(AT_TEN.isLate(status, TODAY, TODAY.atTime(18, 0))).isFalse();
    }

    @Test
    void shouldNotBeLateWithoutAPrediction() {
        PlannedStop stop = new PlannedStop(UUID.randomUUID(), null);
        assertThat(stop.isLate(DeliveryStatus.IN_TRANSIT, TODAY, TODAY.atTime(18, 0))).isFalse();
    }
}
