package com.wmsalves.routeops.deliveries.domain.exception;

import java.util.UUID;

public class DeliveryVersionConflictException extends RuntimeException {

    public DeliveryVersionConflictException(UUID id, long expectedVersion, long currentVersion) {
        super("Delivery %s is at version %d, but the request expected version %d"
                .formatted(id, currentVersion, expectedVersion));
    }
}
