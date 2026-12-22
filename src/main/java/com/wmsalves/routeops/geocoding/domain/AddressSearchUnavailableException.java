package com.wmsalves.routeops.geocoding.domain;

public class AddressSearchUnavailableException extends RuntimeException {

    public AddressSearchUnavailableException(String message) {
        super(message);
    }

    public AddressSearchUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
