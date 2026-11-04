package com.wmsalves.routeops.deliveries.domain.model;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotEditableException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryStatusTransitionException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DeliveryTest {

    private static final Clock INITIAL_CLOCK = Clock.fixed(Instant.parse("2026-01-10T10:00:00Z"), ZoneOffset.UTC);
    private static final Clock LATER_CLOCK = Clock.fixed(Instant.parse("2026-01-10T11:00:00Z"), ZoneOffset.UTC);

    @Test
    void shouldFollowTheCompleteValidLifecycle() {
        Delivery delivery = newDelivery();

        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);
        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.PLANNED);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK);
        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.IN_TRANSIT);
        delivery.changeStatus(DeliveryStatus.DELIVERED, LATER_CLOCK);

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
        delivery.changeStatus(DeliveryStatus.DELIVERED, LATER_CLOCK);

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
    void shouldUpdateDetailsBeforeTransit() {
        Delivery delivery = newDelivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, INITIAL_CLOCK);

        updateDetails(delivery);

        assertThat(delivery.getDescription()).isEqualTo("Updated supplies");
        assertThat(delivery.getPickupAddress()).isEqualTo("3 New Pickup Street");
        assertThat(delivery.getDeliveryAddress()).isEqualTo("4 New Delivery Avenue");
        assertThat(delivery.getPriority()).isEqualTo(DeliveryPriority.LOW);
        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.PLANNED);
        assertThat(delivery.getUpdatedAt()).isEqualTo(LATER_CLOCK.instant());
    }

    @Test
    void shouldRejectDetailUpdatesOnceInTransit() {
        Delivery delivery = newDelivery();
        delivery.changeStatus(DeliveryStatus.PLANNED, LATER_CLOCK);
        delivery.changeStatus(DeliveryStatus.IN_TRANSIT, LATER_CLOCK);

        assertThatThrownBy(() -> updateDetails(delivery))
                .isInstanceOf(DeliveryNotEditableException.class)
                .hasMessage("Delivery details cannot be changed while its status is IN_TRANSIT");
        assertThat(delivery.getDescription()).isEqualTo("Medical supplies");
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

    private void updateDetails(Delivery delivery) {
        delivery.updateDetails("Updated supplies", "3 New Pickup Street", new BigDecimal("-23.000000"),
                new BigDecimal("-46.000000"), "4 New Delivery Avenue", new BigDecimal("-22.000000"),
                new BigDecimal("-43.000000"), DeliveryPriority.LOW, LATER_CLOCK);
    }

    private Delivery newDelivery() {
        return Delivery.create("Medical supplies", "1 Pickup Street", new BigDecimal("-23.550520"),
                new BigDecimal("-46.633308"), "2 Delivery Avenue", new BigDecimal("-22.906847"),
                new BigDecimal("-43.172897"), DeliveryPriority.HIGH, INITIAL_CLOCK);
    }
}
