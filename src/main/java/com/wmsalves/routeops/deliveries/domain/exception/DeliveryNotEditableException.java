package com.wmsalves.routeops.deliveries.domain.exception;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;

public class DeliveryNotEditableException extends RuntimeException {

    public DeliveryNotEditableException(DeliveryStatus status) {
        super("Delivery details cannot be changed while its status is " + status);
    }
}
