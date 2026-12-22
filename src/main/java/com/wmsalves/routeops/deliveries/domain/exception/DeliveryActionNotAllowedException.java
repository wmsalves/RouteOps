package com.wmsalves.routeops.deliveries.domain.exception;

public class DeliveryActionNotAllowedException extends RuntimeException {

    public DeliveryActionNotAllowedException(String message) {
        super(message);
    }
}
