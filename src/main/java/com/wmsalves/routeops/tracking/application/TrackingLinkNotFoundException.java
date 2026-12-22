package com.wmsalves.routeops.tracking.application;

/** A mesma resposta para um código que nunca existiu e para um que expirou. */
public class TrackingLinkNotFoundException extends RuntimeException {

    public TrackingLinkNotFoundException() {
        super("This tracking link does not exist or has expired");
    }
}
