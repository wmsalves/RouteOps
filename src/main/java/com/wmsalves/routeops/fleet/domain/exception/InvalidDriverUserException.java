package com.wmsalves.routeops.fleet.domain.exception;

import java.util.UUID;

public class InvalidDriverUserException extends RuntimeException {

    public InvalidDriverUserException(UUID userId) {
        super("User %s does not exist or does not have the DRIVER role".formatted(userId));
    }
}
