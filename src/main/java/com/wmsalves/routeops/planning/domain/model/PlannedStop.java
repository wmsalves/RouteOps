package com.wmsalves.routeops.planning.domain.model;

import java.time.LocalTime;
import java.util.Objects;
import java.util.UUID;

/** Parada de um plano. O horário é nulo apenas em planos criados antes de as rotas terem previsão. */
public record PlannedStop(UUID deliveryId, LocalTime plannedArrival) {

    public PlannedStop {
        Objects.requireNonNull(deliveryId);
    }
}
