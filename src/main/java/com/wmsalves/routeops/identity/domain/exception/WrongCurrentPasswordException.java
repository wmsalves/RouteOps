package com.wmsalves.routeops.identity.domain.exception;

public class WrongCurrentPasswordException extends RuntimeException {

    public WrongCurrentPasswordException() {
        super("The current password is incorrect");
    }
}
