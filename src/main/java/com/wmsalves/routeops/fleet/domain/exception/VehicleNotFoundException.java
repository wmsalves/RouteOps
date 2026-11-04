package com.wmsalves.routeops.fleet.domain.exception;

import java.util.UUID;

public class VehicleNotFoundException extends RuntimeException {

    public VehicleNotFoundException(UUID id) {
        super("Vehicle %s was not found".formatted(id));
    }
}
