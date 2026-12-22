package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.planning.domain.model.RoutePlanStatus;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/** Situação da operação em um dia. {@code now} é nulo quando o dia consultado não é hoje. */
public record DailyOverview(LocalDate date, LocalTime now, List<RouteOverview> routes, long waitingDeliveries,
                            long urgentWaitingDeliveries) {

    public record RouteOverview(UUID planId, UUID driverId, String driverName, UUID vehicleId, String plate,
                                String vehicleModel, RoutePlanStatus status, Double distanceKm,
                                List<StopOverview> stops) {
    }

    public record StopOverview(UUID deliveryId, String description, String address, LocalTime plannedArrival,
                               DeliveryStatus status, boolean late, FailureReason failureReason,
                               boolean rescheduled) {
    }
}
