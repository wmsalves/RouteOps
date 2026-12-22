package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.RoutingProfile;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.time.LocalTime;
import java.time.ZoneId;

@ConfigurationProperties("routeops.planning")
public record PlanningSettings(ZoneId timeZone, Depot depot, LocalTime departureTime, double averageSpeedKmh,
                               double roadFactor, Duration serviceTime) {

    public record Depot(String name, double latitude, double longitude) {
    }

    /** Montado já na inicialização, para uma configuração inválida impedir a aplicação de subir. */
    public PlanningSettings {
        new RoutingProfile(new GeoPoint(depot.latitude(), depot.longitude()), departureTime, averageSpeedKmh,
                roadFactor, serviceTime);
    }

    public RoutingProfile routingProfile() {
        return new RoutingProfile(new GeoPoint(depot.latitude(), depot.longitude()), departureTime, averageSpeedKmh,
                roadFactor, serviceTime);
    }
}
