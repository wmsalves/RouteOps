package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.planning.domain.exception.InvalidRoutePlanException;
import com.wmsalves.routeops.planning.domain.exception.RoutePlanConflictException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RoutePlanTest {

    @Test
    void shouldKeepTheStopOrder() {
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();

        assertThat(plan(List.of(second, first)).getDeliveryIds()).containsExactly(second, first);
    }

    @Test
    void shouldRejectEmptyPlan() {
        assertThatThrownBy(() -> plan(List.of())).isInstanceOf(InvalidRoutePlanException.class);
    }

    @Test
    void shouldRejectRepeatedDelivery() {
        UUID delivery = UUID.randomUUID();

        assertThatThrownBy(() -> plan(List.of(delivery, delivery))).isInstanceOf(InvalidRoutePlanException.class);
    }

    @Test
    void shouldFollowTheLifecycleFromPlannedToCompleted() {
        RoutePlan plan = plan(List.of(UUID.randomUUID()));
        assertThat(plan.getStatus()).isEqualTo(RoutePlanStatus.PLANNED);

        plan.start(Clock.systemUTC());
        assertThat(plan.getStatus()).isEqualTo(RoutePlanStatus.IN_PROGRESS);

        plan.complete(Clock.systemUTC());
        assertThat(plan.getStatus()).isEqualTo(RoutePlanStatus.COMPLETED);
    }

    @Test
    void shouldRejectCompletingAPlanThatHasNotStarted() {
        RoutePlan plan = plan(List.of(UUID.randomUUID()));

        assertThatThrownBy(() -> plan.complete(Clock.systemUTC()))
                .isInstanceOf(RoutePlanConflictException.class)
                .hasMessage("Route plan status cannot transition from PLANNED to COMPLETED");
    }

    @Test
    void shouldAllowCancellingOnlyBeforeStart() {
        RoutePlan started = plan(List.of(UUID.randomUUID()));
        started.start(Clock.systemUTC());
        RoutePlan cancelled = plan(List.of(UUID.randomUUID()));
        cancelled.cancel(Clock.systemUTC());

        assertThat(cancelled.getStatus()).isEqualTo(RoutePlanStatus.CANCELLED);
        assertThatThrownBy(() -> started.cancel(Clock.systemUTC())).isInstanceOf(RoutePlanConflictException.class);
        assertThatThrownBy(() -> cancelled.start(Clock.systemUTC())).isInstanceOf(RoutePlanConflictException.class);
    }

    private RoutePlan plan(List<UUID> deliveryIds) {
        return RoutePlan.create(UUID.randomUUID(), UUID.randomUUID(), LocalDate.parse("2026-11-05"),
                deliveryIds.stream().map(id -> new PlannedStop(id, LocalTime.of(9, 0))).toList(), 12.5,
                Clock.systemUTC());
    }
}
