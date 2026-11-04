package com.wmsalves.routeops.planning.domain.exception;

public class DeliveryAlreadyPlannedException extends RuntimeException {

    public DeliveryAlreadyPlannedException() {
        super("One of the deliveries already belongs to a route plan");
    }
}
