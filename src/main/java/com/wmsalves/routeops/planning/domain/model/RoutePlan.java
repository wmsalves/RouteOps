package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.planning.domain.exception.InvalidRoutePlanException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public class RoutePlan {

    private final UUID id;
    private final UUID driverId;
    private final UUID vehicleId;
    private final LocalDate plannedDate;
    private final List<UUID> deliveryIds;
    private final Instant createdAt;

    private RoutePlan(UUID id, UUID driverId, UUID vehicleId, LocalDate plannedDate, List<UUID> deliveryIds,
                      Instant createdAt) {
        this.id = Objects.requireNonNull(id);
        this.driverId = Objects.requireNonNull(driverId);
        this.vehicleId = Objects.requireNonNull(vehicleId);
        this.plannedDate = Objects.requireNonNull(plannedDate);
        this.deliveryIds = List.copyOf(deliveryIds);
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    /** A ordem de {@code deliveryIds} é a ordem de atendimento das paradas. */
    public static RoutePlan create(UUID driverId, UUID vehicleId, LocalDate plannedDate, List<UUID> deliveryIds,
                                   Clock clock) {
        if (deliveryIds.isEmpty()) {
            throw new InvalidRoutePlanException("A route plan needs at least one delivery");
        }
        if (new HashSet<>(deliveryIds).size() != deliveryIds.size()) {
            throw new InvalidRoutePlanException("A delivery can appear only once in a route plan");
        }
        return new RoutePlan(UUID.randomUUID(), driverId, vehicleId, plannedDate, deliveryIds, clock.instant());
    }

    public static RoutePlan reconstitute(UUID id, UUID driverId, UUID vehicleId, LocalDate plannedDate,
                                         List<UUID> deliveryIds, Instant createdAt) {
        return new RoutePlan(id, driverId, vehicleId, plannedDate, deliveryIds, createdAt);
    }

    public UUID getId() { return id; }
    public UUID getDriverId() { return driverId; }
    public UUID getVehicleId() { return vehicleId; }
    public LocalDate getPlannedDate() { return plannedDate; }
    public List<UUID> getDeliveryIds() { return deliveryIds; }
    public Instant getCreatedAt() { return createdAt; }
}
