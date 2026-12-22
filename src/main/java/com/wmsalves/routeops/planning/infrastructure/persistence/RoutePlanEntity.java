package com.wmsalves.routeops.planning.infrastructure.persistence;

import com.wmsalves.routeops.planning.domain.model.RoutePlanStatus;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.BatchSize;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "route_plans")
class RoutePlanEntity {

    @Id
    UUID id;

    @Column(name = "driver_id", nullable = false)
    UUID driverId;

    @Column(name = "vehicle_id", nullable = false)
    UUID vehicleId;

    @Column(name = "planned_date", nullable = false)
    LocalDate plannedDate;

    @ElementCollection
    @CollectionTable(name = "route_plan_stops", joinColumns = @JoinColumn(name = "route_plan_id"))
    @OrderColumn(name = "stop_order")
    @BatchSize(size = 100)
    List<RoutePlanStop> stops = new ArrayList<>();

    @Column(name = "distance_km")
    Double distanceKm;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    RoutePlanStatus status;

    @Column(name = "created_at", nullable = false, updatable = false)
    Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    Instant updatedAt;

    @Version
    @Column(nullable = false)
    Long version;

    protected RoutePlanEntity() {
    }
}
