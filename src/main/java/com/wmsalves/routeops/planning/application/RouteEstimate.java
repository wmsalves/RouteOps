package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.planning.domain.model.RouteSchedule;
import com.wmsalves.routeops.planning.domain.model.RouteStop;

import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/** Previsão de uma ordem de paradas, calculada sem salvar nada. */
public record RouteEstimate(double distanceKm, int loadKg, LocalTime departure, LocalTime finish,
                            List<StopEstimate> stops) {

    public record StopEstimate(UUID deliveryId, LocalTime arrival, boolean late) {
    }

    static RouteEstimate of(List<RouteStop> stops, RouteSchedule schedule, LocalTime departure) {
        return new RouteEstimate(schedule.distanceKm(), stops.stream().mapToInt(RouteStop::weightKg).sum(),
                departure, schedule.finish(), schedule.arrivals().stream()
                .map(arrival -> new StopEstimate(arrival.stop().deliveryId(), arrival.time(), arrival.late()))
                .toList());
    }
}
