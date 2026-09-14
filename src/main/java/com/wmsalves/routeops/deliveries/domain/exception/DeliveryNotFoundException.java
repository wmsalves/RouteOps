package com.wmsalves.routeops.deliveries.domain.exception;

import java.util.UUID;

public class DeliveryNotFoundException extends RuntimeException {

    public DeliveryNotFoundException(UUID id) {
        super("Delivery with id %s was not found".formatted(id));
    }
}
