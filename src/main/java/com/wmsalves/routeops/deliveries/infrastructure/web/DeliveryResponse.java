package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record DeliveryResponse(
        UUID id,
        String description,
        String pickupAddress,
        BigDecimal pickupLatitude,
        BigDecimal pickupLongitude,
        String deliveryAddress,
        BigDecimal deliveryLatitude,
        BigDecimal deliveryLongitude,
        DeliveryPriority priority,
        DeliveryStatus status,
        Instant createdAt,
        Instant updatedAt,
        Long version
) {
    static DeliveryResponse from(Delivery delivery) {
        return new DeliveryResponse(delivery.getId(), delivery.getDescription(), delivery.getPickupAddress(),
                delivery.getPickupLatitude(), delivery.getPickupLongitude(), delivery.getDeliveryAddress(),
                delivery.getDeliveryLatitude(), delivery.getDeliveryLongitude(), delivery.getPriority(),
                delivery.getStatus(), delivery.getCreatedAt(), delivery.getUpdatedAt(),
                delivery.getVersion());
    }
}
