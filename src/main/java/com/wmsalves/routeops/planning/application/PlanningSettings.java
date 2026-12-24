package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.RoutingProfile;
import com.wmsalves.routeops.planning.domain.model.StraightLineTravel;
import com.wmsalves.routeops.planning.domain.model.TravelTable;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

@ConfigurationProperties("routeops.planning")
public record PlanningSettings(ZoneId timeZone, Depot depot, LocalTime departureTime, double averageSpeedKmh,
                               double roadFactor, Duration serviceTime) {

    public record Depot(String name, double latitude, double longitude) {
    }

    /** Montados já na inicialização, para uma configuração inválida impedir a aplicação de subir. */
    public PlanningSettings {
        profile(depot, departureTime, serviceTime, new StraightLineTravel(averageSpeedKmh, roadFactor));
    }

    /** Minuto atual no fuso da operação. */
    public LocalDateTime now(Clock clock) {
        return LocalDateTime.ofInstant(clock.instant(), timeZone).truncatedTo(ChronoUnit.MINUTES);
    }

    public StraightLineTravel straightLineTravel() {
        return new StraightLineTravel(averageSpeedKmh, roadFactor);
    }

    public GeoPoint depotLocation() {
        return new GeoPoint(depot.latitude(), depot.longitude());
    }

    public RoutingProfile routingProfile(TravelTable travel) {
        return profile(depot, departureTime, serviceTime, travel);
    }

    private static RoutingProfile profile(Depot depot, LocalTime departure, Duration serviceTime, TravelTable travel) {
        return new RoutingProfile(new GeoPoint(depot.latitude(), depot.longitude()), departure, serviceTime, travel);
    }
}
