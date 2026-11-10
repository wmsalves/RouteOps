package com.wmsalves.routeops.identity.domain.exception;

public class CannotDeactivateSelfException extends RuntimeException {

    public CannotDeactivateSelfException() {
        super("You cannot deactivate your own user");
    }
}
