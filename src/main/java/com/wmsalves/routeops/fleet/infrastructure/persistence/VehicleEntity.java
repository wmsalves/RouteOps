package com.wmsalves.routeops.fleet.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "vehicles")
class VehicleEntity {

    @Id
    UUID id;

    @Column(nullable = false, unique = true, length = 10)
    String plate;

    @Column(nullable = false, length = 100)
    String model;

    @Column(name = "capacity_kg", nullable = false)
    int capacityKg;

    @Column(name = "created_at", nullable = false, updatable = false)
    Instant createdAt;

    protected VehicleEntity() {
    }
}
