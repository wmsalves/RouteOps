package com.wmsalves.routeops.planning.domain.model;

import java.time.Duration;
import java.time.LocalTime;
import java.util.Objects;

/** De onde a rota sai, a que horas e com que ritmo; é o que transforma uma ordem de paradas em horários. */
public record RoutingProfile(GeoPoint depot, LocalTime departure, Duration serviceTime, TravelTable travel) {

    public RoutingProfile {
        Objects.requireNonNull(depot);
        Objects.requireNonNull(departure);
        Objects.requireNonNull(serviceTime);
        Objects.requireNonNull(travel);
        if (serviceTime.isNegative()) {
            throw new IllegalArgumentException("The service time cannot be negative");
        }
    }
}
