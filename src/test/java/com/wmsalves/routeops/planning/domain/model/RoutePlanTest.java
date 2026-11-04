package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.planning.domain.exception.InvalidRoutePlanException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.LocalDate;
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

    private RoutePlan plan(List<UUID> deliveryIds) {
        return RoutePlan.create(UUID.randomUUID(), UUID.randomUUID(), LocalDate.parse("2026-11-05"), deliveryIds,
                Clock.systemUTC());
    }
}
