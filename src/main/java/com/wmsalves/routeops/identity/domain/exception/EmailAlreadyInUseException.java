package com.wmsalves.routeops.identity.domain.exception;

public class EmailAlreadyInUseException extends RuntimeException {

    public EmailAlreadyInUseException(String email) {
        super("A user with email %s already exists".formatted(email));
    }
}
