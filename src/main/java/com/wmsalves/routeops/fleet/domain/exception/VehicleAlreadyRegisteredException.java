package com.wmsalves.routeops.fleet.domain.exception;

public class VehicleAlreadyRegisteredException extends RuntimeException {

    public VehicleAlreadyRegisteredException(String plate) {
        super("A vehicle with plate %s already exists".formatted(plate));
    }
}
