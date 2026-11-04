package com.wmsalves.routeops.fleet.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "drivers")
class DriverEntity {

    @Id
    UUID id;

    @Column(name = "user_id", nullable = false, unique = true)
    UUID userId;

    @Column(nullable = false, length = 255)
    String name;

    @Column(name = "license_number", nullable = false, unique = true, length = 30)
    String licenseNumber;

    @Column(name = "created_at", nullable = false, updatable = false)
    Instant createdAt;

    protected DriverEntity() {
    }
}
