package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.deliveries.domain.model.ProofOfDelivery;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalTime;
import java.util.UUID;

public record DeliveryResponse(
        UUID id,
        String description,
        String deliveryAddress,
        BigDecimal deliveryLatitude,
        BigDecimal deliveryLongitude,
        DeliveryPriority priority,
        int weightKg,
        LocalTime windowStart,
        LocalTime windowEnd,
        DeliveryStatus status,
        FailureReason failureReason,
        UUID rescheduledAs,
        ProofOfDelivery proof,
        Instant createdAt,
        Instant updatedAt,
        Long version
) {

    public static DeliveryResponse from(Delivery delivery) {
        DeliveryDetails details = delivery.getDetails();
        return new DeliveryResponse(delivery.getId(), details.description(), details.address(),
                details.latitude(), details.longitude(), details.priority(), details.weightKg(),
                details.windowStart(), details.windowEnd(), delivery.getStatus(), delivery.getFailureReason(),
                delivery.getRescheduledAs(), delivery.getProof(), delivery.getCreatedAt(), delivery.getUpdatedAt(),
                delivery.getVersion());
    }
}
