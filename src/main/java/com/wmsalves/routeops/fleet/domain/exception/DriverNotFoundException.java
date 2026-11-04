package com.wmsalves.routeops.fleet.domain.exception;

import java.util.UUID;

public class DriverNotFoundException extends RuntimeException {

    public DriverNotFoundException(UUID id) {
        super("Driver %s was not found".formatted(id));
    }
}
