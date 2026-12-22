package com.wmsalves.routeops.planning.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.time.LocalTime;
import java.util.UUID;

@Embeddable
record RoutePlanStop(
        @Column(name = "delivery_id", nullable = false) UUID deliveryId,
        @Column(name = "planned_arrival") LocalTime plannedArrival
) {
}
