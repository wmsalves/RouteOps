package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;

import java.math.BigDecimal;

public record UpdateDeliveryCommand(
        String description,
        String pickupAddress,
        BigDecimal pickupLatitude,
        BigDecimal pickupLongitude,
        String deliveryAddress,
        BigDecimal deliveryLatitude,
        BigDecimal deliveryLongitude,
        DeliveryPriority priority,
        long expectedVersion
) {
}
