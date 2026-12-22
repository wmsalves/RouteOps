package com.wmsalves.routeops.tracking.application;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

/**
 * O que qualquer pessoa com o link pode ver. Como o link pode ser repassado, ficam de fora o endereço, o motorista, as
 * outras entregas, quem recebeu e a assinatura. Um campo novo aqui se torna público.
 *
 * @param stopsBefore paradas abertas antes desta; nulo enquanto a rota não saiu
 * @param newAttempt se esta é outra tentativa da entrega para a qual o link foi criado
 */
public record TrackingView(String description, DeliveryStatus status, LocalDate date, LocalTime expectedFrom,
                           LocalTime expectedUntil, boolean late, Integer stopsBefore, FailureReason failureReason,
                           boolean newAttempt, Instant finishedAt) {

    /** Uma hora exata prometeria uma precisão que a estimativa não tem. */
    private static final Duration MARGIN = Duration.ofMinutes(30);

    static TrackingView of(Delivery delivery, RoutePlan plan, int openStopsBefore, boolean newAttempt,
                           LocalDateTime now) {
        DeliveryDetails details = delivery.getDetails();
        DeliveryStatus status = delivery.getStatus();
        if (status.isFinished()) {
            Instant finishedAt = delivery.getProof() == null ? delivery.getUpdatedAt() : delivery.getProof().deliveredAt();
            return new TrackingView(details.description(), status, null, null, null, false, null,
                    delivery.getFailureReason(), newAttempt, finishedAt);
        }
        if (plan == null) {
            return new TrackingView(details.description(), status, null, null, null, false, null, null, newAttempt, null);
        }
        LocalTime arrival = plan.getStops().stream()
                .filter(stop -> stop.deliveryId().equals(delivery.getId()) && stop.plannedArrival() != null)
                .map(PlannedStop::plannedArrival)
                .findFirst().orElse(null);
        LocalTime from = arrival == null ? null : later(minus(arrival), details.windowStart());
        LocalTime until = arrival == null ? null : plus(arrival);
        return new TrackingView(details.description(), status, plan.getPlannedDate(), from, until,
                until != null && now.isAfter(plan.getPlannedDate().atTime(until)),
                status == DeliveryStatus.IN_TRANSIT ? openStopsBefore : null, null, newAttempt, null);
    }

    /** O motorista não entrega antes de a janela abrir. */
    private static LocalTime later(LocalTime first, LocalTime second) {
        return first.isAfter(second) ? first : second;
    }

    private static LocalTime minus(LocalTime time) {
        return time.isBefore(LocalTime.MIDNIGHT.plus(MARGIN)) ? LocalTime.MIDNIGHT : time.minus(MARGIN);
    }

    private static LocalTime plus(LocalTime time) {
        LocalTime later = time.plus(MARGIN);
        return later.isBefore(time) ? LocalTime.of(23, 59) : later;
    }
}
