package com.wmsalves.routeops.tracking.application;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.ProofOfDelivery;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class TrackingViewTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-01-10T10:00:00Z"), ZoneOffset.UTC);
    private static final LocalDate DAY = LocalDate.of(2026, 1, 10);
    private static final LocalDateTime MORNING = DAY.atTime(9, 0);

    @Test
    void shouldPromiseNoTimeWithoutARoute() {
        TrackingView view = TrackingView.of(delivery(), null, 0, false, MORNING);

        assertThat(view.status()).isEqualTo(DeliveryStatus.CREATED);
        assertThat(view.date()).isNull();
        assertThat(view.expectedFrom()).isNull();
    }

    @Test
    void shouldGiveARangeAroundTheArrivalAndCountStopsOnlyOnTheWay() {
        Delivery delivery = delivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, CLOCK);
        TrackingView planned = TrackingView.of(delivery, plan(delivery, 10, 15), 2, false, MORNING);
        assertThat(planned.date()).isEqualTo(DAY);
        assertThat(planned.expectedFrom()).isEqualTo(LocalTime.of(9, 45));
        assertThat(planned.expectedUntil()).isEqualTo(LocalTime.of(10, 45));
        assertThat(planned.stopsBefore()).isNull();

        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, CLOCK);
        assertThat(TrackingView.of(delivery, plan(delivery, 10, 15), 2, false, MORNING).stopsBefore()).isEqualTo(2);
    }

    @Test
    void shouldNotPromiseBeforeTheWindowOpensNorAfterMidnight() {
        Delivery delivery = delivery();
        assertThat(TrackingView.of(delivery, plan(delivery, 8, 10), 0, false, MORNING).expectedFrom())
                .isEqualTo(LocalTime.of(8, 0));
        assertThat(TrackingView.of(delivery, plan(delivery, 23, 50), 0, false, MORNING).expectedUntil())
                .isEqualTo(LocalTime.of(23, 59));
    }

    @Test
    void shouldBeLateOnlyAfterTheWholeRange() {
        Delivery delivery = delivery();
        RoutePlan plan = plan(delivery, 10, 15);

        assertThat(TrackingView.of(delivery, plan, 0, false, DAY.atTime(10, 45)).late()).isFalse();
        assertThat(TrackingView.of(delivery, plan, 0, false, DAY.atTime(10, 46)).late()).isTrue();
    }

    @Test
    void shouldShowWhenItWasDelivered() {
        Delivery delivery = delivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, CLOCK);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, CLOCK);
        Instant received = Instant.parse("2026-01-10T09:55:00Z");
        delivery.deliver(new ProofOfDelivery("Helena", null, received), CLOCK);

        TrackingView view = TrackingView.of(delivery, null, 0, true, MORNING);

        assertThat(view.finishedAt()).isEqualTo(received);
        assertThat(view.newAttempt()).isTrue();
        assertThat(view.stopsBefore()).isNull();
    }

    private static RoutePlan plan(Delivery delivery, int hour, int minute) {
        return RoutePlan.create(UUID.randomUUID(), UUID.randomUUID(), DAY,
                List.of(new PlannedStop(delivery.getId(), LocalTime.of(hour, minute))), 10, CLOCK);
    }

    private static Delivery delivery() {
        return Delivery.create(new DeliveryDetails("Books", "2 Delivery Avenue", BigDecimal.ZERO, BigDecimal.ZERO,
                DeliveryPriority.NORMAL, 10, LocalTime.of(8, 0), LocalTime.of(18, 0)), CLOCK);
    }
}
