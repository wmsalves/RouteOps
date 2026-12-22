package com.wmsalves.routeops.deliveries.domain.model;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryActionNotAllowedException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotEditableException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryDetailsException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryStatusTransitionException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DeliveryTest {

    private static final Clock INITIAL_CLOCK = Clock.fixed(Instant.parse("2026-01-10T10:00:00Z"), ZoneOffset.UTC);
    private static final Clock LATER_CLOCK = Clock.fixed(Instant.parse("2026-01-10T11:00:00Z"), ZoneOffset.UTC);
    private static final ProofOfDelivery PROOF =
            new ProofOfDelivery("Helena Souza", "M10 10L20 25", LATER_CLOCK.instant());

    @Test
    void shouldFollowTheCompleteValidLifecycle() {
        Delivery delivery = newDelivery();

        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);
        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.PLANNED);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK);
        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.IN_TRANSIT);
        delivery.deliver(PROOF, LATER_CLOCK);

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.DELIVERED);
        assertThat(delivery.getUpdatedAt()).isEqualTo(LATER_CLOCK.instant());
    }

    @Test
    void shouldRejectSkippedStatus() {
        Delivery delivery = newDelivery();

        assertThatThrownBy(() -> delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class)
                .hasMessage("Delivery status cannot transition from CREATED to IN_TRANSIT");
    }

    @Test
    void shouldRejectChangesAfterDelivery() {
        Delivery delivery = newDelivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK);
        delivery.deliver(PROOF, LATER_CLOCK);

        assertThatThrownBy(() -> delivery.changeStatus(DeliveryStatus.CANCELLED, LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
        assertThatThrownBy(() -> delivery.cancel(LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
    }

    @Test
    void shouldAllowCancellationBeforeDeliveryAndMakeItTerminal() {
        Delivery delivery = newDelivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);

        delivery.cancel(LATER_CLOCK);

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.CANCELLED);
        assertThatThrownBy(() -> delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
        assertThatThrownBy(() -> delivery.cancel(LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
    }

    @Test
    void shouldUpdateDetailsWhileWaitingForAPlan() {
        Delivery delivery = newDelivery();

        updateDetails(delivery);

        assertThat(delivery.getDetails().description()).isEqualTo("Updated supplies");
        assertThat(delivery.getDetails().weightKg()).isEqualTo(30);
        assertThat(delivery.getDetails().windowEnd()).isEqualTo(LocalTime.of(12, 0));
        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.CREATED);
        assertThat(delivery.getUpdatedAt()).isEqualTo(LATER_CLOCK.instant());
    }

    @Test
    void shouldRejectDetailUpdatesOnceInAPlan() {
        Delivery delivery = newDelivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);

        assertThatThrownBy(() -> updateDetails(delivery))
                .isInstanceOf(DeliveryNotEditableException.class)
                .hasMessage("Delivery details cannot be changed while its status is PLANNED");
        assertThat(delivery.getDetails().description()).isEqualTo("Medical supplies");
    }

    @Test
    void shouldDeliverOnlyInTransitAndOnlyWithAProof() {
        Delivery delivery = newDelivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);
        assertThatThrownBy(() -> delivery.deliver(PROOF, LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK);
        assertThatThrownBy(() -> delivery.changeStatus(DeliveryStatus.DELIVERED, LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);

        delivery.deliver(PROOF, LATER_CLOCK);

        assertThat(delivery.getProof()).isEqualTo(PROOF);
    }

    @Test
    void shouldRecordAFailureOnlyInTransit() {
        Delivery delivery = newDelivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);
        assertThatThrownBy(() -> delivery.fail(FailureReason.REFUSED, LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK);

        delivery.fail(FailureReason.RECIPIENT_ABSENT, LATER_CLOCK);

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.FAILED);
        assertThat(delivery.getFailureReason()).isEqualTo(FailureReason.RECIPIENT_ABSENT);
        assertThatThrownBy(() -> delivery.cancel(LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
    }

    @Test
    void shouldRescheduleAFailedDeliveryOnceKeepingItAsHistory() {
        Delivery failed = newDelivery();
        assertThatThrownBy(() -> failed.reschedule(LATER_CLOCK)).isInstanceOf(DeliveryActionNotAllowedException.class);
        failed.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);
        failed.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK);
        failed.fail(FailureReason.RECIPIENT_ABSENT, LATER_CLOCK);

        Delivery retry = failed.reschedule(LATER_CLOCK);

        assertThat(retry.getStatus()).isEqualTo(DeliveryStatus.CREATED);
        assertThat(retry.getDetails()).isEqualTo(failed.getDetails());
        assertThat(failed.getStatus()).isEqualTo(DeliveryStatus.FAILED);
        assertThat(failed.getRescheduledAs()).isEqualTo(retry.getId());
        assertThatThrownBy(() -> failed.reschedule(LATER_CLOCK)).isInstanceOf(DeliveryActionNotAllowedException.class);
    }

    @Test
    void shouldRejectInvalidWeightAndWindow() {
        assertThatThrownBy(() -> details(0, 8, 11)).isInstanceOf(InvalidDeliveryDetailsException.class);
        assertThatThrownBy(() -> details(10, 11, 11)).isInstanceOf(InvalidDeliveryDetailsException.class);
    }

    @Test
    void shouldRejectDetailUpdatesAfterCancellation() {
        Delivery delivery = newDelivery();
        delivery.cancel(LATER_CLOCK);

        assertThatThrownBy(() -> updateDetails(delivery)).isInstanceOf(DeliveryNotEditableException.class);
    }

    @Test
    void shouldReleaseOnlyAPlannedDelivery() {
        Delivery planned = newDelivery();
        planned.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);

        planned.release(LATER_CLOCK);

        assertThat(planned.getStatus()).isEqualTo(DeliveryStatus.CREATED);
        assertThatThrownBy(() -> newDelivery().release(LATER_CLOCK))
                .isInstanceOf(InvalidDeliveryStatusTransitionException.class);
    }

    private static DeliveryDetails details(int weightKg, int windowStartHour, int windowEndHour) {
        return new DeliveryDetails("Medical supplies", "2 Delivery Avenue", BigDecimal.ZERO, BigDecimal.ZERO,
                DeliveryPriority.HIGH, weightKg, LocalTime.of(windowStartHour, 0), LocalTime.of(windowEndHour, 0));
    }

    private void updateDetails(Delivery delivery) {
        delivery.updateDetails(new DeliveryDetails("Updated supplies", "4 New Delivery Avenue",
                new BigDecimal("-19.900000"), new BigDecimal("-43.900000"), DeliveryPriority.LOW, 30,
                LocalTime.of(9, 0), LocalTime.of(12, 0)), LATER_CLOCK);
    }

    private Delivery newDelivery() {
        return Delivery.create(new DeliveryDetails("Medical supplies", "2 Delivery Avenue",
                new BigDecimal("-19.920000"), new BigDecimal("-43.922000"), DeliveryPriority.HIGH, 120,
                LocalTime.of(8, 0), LocalTime.of(11, 0)), INITIAL_CLOCK);
    }
}
