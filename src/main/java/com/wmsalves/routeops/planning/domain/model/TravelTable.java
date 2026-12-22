package com.wmsalves.routeops.planning.domain.model;

/** Distância e tempo de um ponto a outro. A ida e a volta podem diferir, por causa do sentido das ruas. */
@FunctionalInterface
public interface TravelTable {

    Leg between(GeoPoint from, GeoPoint to);

    record Leg(double km, double minutes) {
    }
}
