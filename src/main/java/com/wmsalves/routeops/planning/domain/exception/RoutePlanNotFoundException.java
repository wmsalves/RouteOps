package com.wmsalves.routeops.planning.domain.exception;

import java.util.UUID;

public class RoutePlanNotFoundException extends RuntimeException {

    public RoutePlanNotFoundException(UUID id) {
        super("Route plan %s was not found".formatted(id));
    }
}
