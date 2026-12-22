package com.wmsalves.routeops.planning.domain.model;

/** Estimativa que não depende de um mapa de ruas: linha reta, corrigida por um fator, em velocidade constante. */
public record StraightLineTravel(double averageSpeedKmh, double roadFactor) implements TravelTable {

    public StraightLineTravel {
        if (averageSpeedKmh <= 0) {
            throw new IllegalArgumentException("The average speed must be positive");
        }
        if (roadFactor < 1) {
            throw new IllegalArgumentException("The road factor cannot make a road shorter than a straight line");
        }
    }

    @Override
    public Leg between(GeoPoint from, GeoPoint to) {
        double km = from.distanceKmTo(to) * roadFactor;
        return new Leg(km, km / averageSpeedKmh * 60);
    }
}
