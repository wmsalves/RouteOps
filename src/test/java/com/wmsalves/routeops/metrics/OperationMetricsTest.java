package com.wmsalves.routeops.metrics;

import com.wmsalves.routeops.deliveries.application.DeliveryFinished;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.deliveries.domain.model.ProofOfDelivery;
import com.wmsalves.routeops.planning.application.PlanningSettings;
import com.wmsalves.routeops.planning.application.RoutePlanRepository;
import com.wmsalves.routeops.planning.application.RoutePlanned;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class OperationMetricsTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-01-10T10:00:00Z"), ZoneOffset.UTC);

    private final MeterRegistry registry = new SimpleMeterRegistry();
    private final RoutePlanRepository routePlans = mock(RoutePlanRepository.class);
    private final OperationMetrics metrics = new OperationMetrics(registry, routePlans, new PlanningSettings(
            ZoneId.of("America/Sao_Paulo"), new PlanningSettings.Depot("CD", 0, 0), LocalTime.of(8, 0), 25, 1.3,
            Duration.ofMinutes(10)));

    @Test
    void shouldMeasureTheDelayInTheTimeZoneOfTheOperation() {
        // Planejada para as 10h em São Paulo, que são 13h em UTC.
        finish(inTransit(), "2026-01-10T13:20:00Z");
        finish(inTransit(), "2026-01-10T12:30:00Z");

        Timer delay = registry.get("routeops.deliveries.delay").timer();
        assertThat(delay.count()).isEqualTo(2);
        assertThat(delay.max(TimeUnit.MINUTES)).isEqualTo(20);
        assertThat(delay.totalTime(TimeUnit.MINUTES)).isEqualTo(20);
        assertThat(finished("delivered", "none")).isEqualTo(2);
    }

    @Test
    void shouldCountFailuresByReasonWithoutMeasuringADelay() {
        Delivery delivery = inTransit();
        delivery.fail(FailureReason.RECIPIENT_ABSENT, CLOCK);

        metrics.on(new DeliveryFinished(delivery));

        assertThat(finished("failed", "recipient_absent")).isEqualTo(1);
        assertThat(registry.get("routeops.deliveries.delay").timer().count()).isZero();
    }

    @Test
    void shouldCountRoutesAndTheirStops() {
        metrics.on(new RoutePlanned(planOf(delivery())));

        assertThat(registry.get("routeops.routes.planned").counter().count()).isEqualTo(1);
        assertThat(registry.get("routeops.routes.planned.stops").counter().count()).isEqualTo(1);
    }

    @Test
    void shouldRefuseAShortTokenAndNeverPrintIt() {
        assertThatThrownBy(() -> new MetricsSettings("short")).isInstanceOf(IllegalArgumentException.class);
        assertThat(new MetricsSettings("").enabled()).isFalse();
        String token = "t".repeat(32);
        assertThat(new MetricsSettings(token).toString()).doesNotContain(token);
    }

    private void finish(Delivery delivery, String deliveredAt) {
        when(routePlans.findActiveByDeliveryId(delivery.getId())).thenReturn(Optional.of(planOf(delivery)));
        delivery.deliver(new ProofOfDelivery("Helena", null, Instant.parse(deliveredAt)), CLOCK);
        metrics.on(new DeliveryFinished(delivery));
    }

    private double finished(String outcome, String reason) {
        return registry.get("routeops.deliveries.finished").tags("outcome", outcome, "reason", reason).counter().count();
    }

    private static RoutePlan planOf(Delivery delivery) {
        return RoutePlan.create(UUID.randomUUID(), UUID.randomUUID(), LocalDate.of(2026, 1, 10),
                List.of(new PlannedStop(delivery.getId(), LocalTime.of(10, 0))), 10, CLOCK);
    }

    private static Delivery inTransit() {
        Delivery delivery = delivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, CLOCK);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, CLOCK);
        return delivery;
    }

    private static Delivery delivery() {
        return Delivery.create(new DeliveryDetails("Books", "2 Delivery Avenue", BigDecimal.ZERO, BigDecimal.ZERO,
                DeliveryPriority.NORMAL, 10, LocalTime.of(8, 0), LocalTime.of(18, 0)), CLOCK);
    }
}
