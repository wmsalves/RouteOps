package com.wmsalves.routeops.identity.domain.exception;

import com.wmsalves.routeops.identity.domain.model.PasswordPolicy;

public class InvalidPasswordException extends RuntimeException {

    public InvalidPasswordException() {
        super("Password must have at least %d characters and at most %d bytes"
                .formatted(PasswordPolicy.MIN_LENGTH, PasswordPolicy.MAX_BYTES));
    }
}
