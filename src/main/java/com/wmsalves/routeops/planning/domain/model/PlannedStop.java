package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Objects;
import java.util.UUID;

/** Parada de um plano. O horário é nulo apenas em planos criados antes de as rotas terem previsão. */
public record PlannedStop(UUID deliveryId, LocalTime plannedArrival) {

    /** Evita acusar atraso por uma diferença que a própria estimativa de horário já tem. */
    private static final Duration LATE_TOLERANCE = Duration.ofMinutes(15);

    public PlannedStop {
        Objects.requireNonNull(deliveryId);
    }

    /** @param now minuto atual no fuso da operação */
    public boolean isLate(DeliveryStatus status, LocalDate plannedDate, LocalDateTime now) {
        return !status.isFinished()
                && plannedArrival != null
                && now.isAfter(plannedDate.atTime(plannedArrival).plus(LATE_TOLERANCE));
    }
}
