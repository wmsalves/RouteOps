package com.wmsalves.routeops.planning.infrastructure.routing;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param url           endereço de um servidor OSRM; vazio usa sempre a linha reta
 * @param trafficFactor multiplica os tempos do servidor, que supõem ruas livres
 */
@ConfigurationProperties("routeops.routing")
public record RoutingSettings(String url, double trafficFactor) {

    public RoutingSettings {
        if (trafficFactor <= 0) {
            throw new IllegalArgumentException("The traffic factor must be positive");
        }
    }
}
