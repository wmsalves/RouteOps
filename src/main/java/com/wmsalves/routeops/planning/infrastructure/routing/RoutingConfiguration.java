package com.wmsalves.routeops.planning.infrastructure.routing;

import com.wmsalves.routeops.planning.application.PlanningSettings;
import com.wmsalves.routeops.planning.application.RoadNetwork;
import com.wmsalves.routeops.shared.infrastructure.http.OutboundHttpSettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

import java.time.Clock;

@Configuration
class RoutingConfiguration {

    @Bean
    RoadNetwork roadNetwork(RoutingSettings routing, PlanningSettings planning, OutboundHttpSettings http, Clock clock) {
        RoadNetwork straightLine = new StraightLineRoadNetwork(planning.straightLineTravel());
        if (!StringUtils.hasText(routing.url())) {
            return straightLine;
        }
        return new OsrmRoadNetwork(new OsrmClient(http.clientFor(routing.url())), straightLine,
                routing.trafficFactor(), http.newPacer(), clock);
    }
}
