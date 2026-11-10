package com.wmsalves.routeops.identity.domain.exception;

import java.util.UUID;

public class UserNotFoundException extends RuntimeException {

    public UserNotFoundException(UUID id) {
        super("User %s was not found".formatted(id));
    }
}
