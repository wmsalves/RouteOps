package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.planning.domain.exception.InvalidRoutePlanException;
import com.wmsalves.routeops.planning.domain.exception.RoutePlanConflictException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public class RoutePlan {

    private final UUID id;
    private final UUID driverId;
    private final UUID vehicleId;
    private final LocalDate plannedDate;
    private final List<PlannedStop> stops;
    /** Nula apenas em planos criados antes de as rotas terem previsão. */
    private final Double distanceKm;
    private RoutePlanStatus status;
    private final Instant createdAt;
    private Instant updatedAt;
    /** Definida pela persistência; fica nula até o plano ser salvo pela primeira vez. */
    private final Long version;

    private RoutePlan(UUID id, UUID driverId, UUID vehicleId, LocalDate plannedDate, List<PlannedStop> stops,
                      Double distanceKm, RoutePlanStatus status, Instant createdAt, Instant updatedAt, Long version) {
        this.id = Objects.requireNonNull(id);
        this.driverId = Objects.requireNonNull(driverId);
        this.vehicleId = Objects.requireNonNull(vehicleId);
        this.plannedDate = Objects.requireNonNull(plannedDate);
        this.stops = List.copyOf(stops);
        this.distanceKm = distanceKm;
        this.status = Objects.requireNonNull(status);
        this.createdAt = Objects.requireNonNull(createdAt);
        this.updatedAt = Objects.requireNonNull(updatedAt);
        this.version = version;
    }

    /** A ordem de {@code stops} é a ordem de atendimento das paradas. */
    public static RoutePlan create(UUID driverId, UUID vehicleId, LocalDate plannedDate, List<PlannedStop> stops,
                                   double distanceKm, Clock clock) {
        if (stops.isEmpty()) {
            throw new InvalidRoutePlanException("A route plan needs at least one delivery");
        }
        if (stops.stream().map(PlannedStop::deliveryId).distinct().count() != stops.size()) {
            throw new InvalidRoutePlanException("A delivery can appear only once in a route plan");
        }
        Instant now = clock.instant();
        return new RoutePlan(UUID.randomUUID(), driverId, vehicleId, plannedDate, stops, distanceKm,
                RoutePlanStatus.PLANNED, now, now, null);
    }

    public static RoutePlan reconstitute(UUID id, UUID driverId, UUID vehicleId, LocalDate plannedDate,
                                         List<PlannedStop> stops, Double distanceKm, RoutePlanStatus status,
                                         Instant createdAt, Instant updatedAt, Long version) {
        return new RoutePlan(id, driverId, vehicleId, plannedDate, stops, distanceKm, status, createdAt, updatedAt,
                version);
    }

    public void start(Clock clock) {
        transition(RoutePlanStatus.PLANNED, RoutePlanStatus.IN_PROGRESS, clock);
    }

    public void complete(Clock clock) {
        transition(RoutePlanStatus.IN_PROGRESS, RoutePlanStatus.COMPLETED, clock);
    }

    public void cancel(Clock clock) {
        transition(RoutePlanStatus.PLANNED, RoutePlanStatus.CANCELLED, clock);
    }

    private void transition(RoutePlanStatus requiredStatus, RoutePlanStatus targetStatus, Clock clock) {
        if (status != requiredStatus) {
            throw new RoutePlanConflictException(
                    "Route plan status cannot transition from %s to %s".formatted(status, targetStatus));
        }
        status = targetStatus;
        updatedAt = clock.instant();
    }

    public UUID getId() { return id; }
    public UUID getDriverId() { return driverId; }
    public UUID getVehicleId() { return vehicleId; }
    public LocalDate getPlannedDate() { return plannedDate; }
    public List<PlannedStop> getStops() { return stops; }
    public List<UUID> getDeliveryIds() { return stops.stream().map(PlannedStop::deliveryId).toList(); }
    public Double getDistanceKm() { return distanceKm; }
    public RoutePlanStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getVersion() { return version; }
}
