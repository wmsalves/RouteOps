package com.wmsalves.routeops.fleet.domain.exception;

public class DriverAlreadyRegisteredException extends RuntimeException {

    public DriverAlreadyRegisteredException() {
        super("A driver with this user or license number already exists");
    }
}
