package com.wmsalves.routeops.planning.domain.model;

import java.time.Duration;
import java.time.LocalTime;
import java.util.Objects;

/** De onde a rota sai, a que horas e com que ritmo; é o que transforma uma ordem de paradas em horários. */
public record RoutingProfile(GeoPoint depot, LocalTime departure, double averageSpeedKmh, double roadFactor,
                             Duration serviceTime) {

    public RoutingProfile {
        Objects.requireNonNull(depot);
        Objects.requireNonNull(departure);
        Objects.requireNonNull(serviceTime);
        if (averageSpeedKmh <= 0) {
            throw new IllegalArgumentException("The average speed must be positive");
        }
        if (roadFactor < 1) {
            throw new IllegalArgumentException("The road factor cannot make a road shorter than a straight line");
        }
        if (serviceTime.isNegative()) {
            throw new IllegalArgumentException("The service time cannot be negative");
        }
    }

    double roadKm(GeoPoint from, GeoPoint to) {
        return from.distanceKmTo(to) * roadFactor;
    }

    double travelMinutes(double km) {
        return km / averageSpeedKmh * 60;
    }
}
