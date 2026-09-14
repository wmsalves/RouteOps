package com.wmsalves.routeops.deliveries.domain.exception;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;

public class InvalidDeliveryStatusTransitionException extends RuntimeException {

    public InvalidDeliveryStatusTransitionException(DeliveryStatus currentStatus, DeliveryStatus targetStatus) {
        super("Delivery status cannot transition from %s to %s".formatted(currentStatus, targetStatus));
    }
}
