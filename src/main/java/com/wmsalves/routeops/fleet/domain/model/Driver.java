package com.wmsalves.routeops.fleet.domain.model;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

public class Driver {

    private final UUID id;
    private final UUID userId;
    private final String name;
    private final String licenseNumber;
    private final Instant createdAt;

    private Driver(UUID id, UUID userId, String name, String licenseNumber, Instant createdAt) {
        this.id = Objects.requireNonNull(id);
        this.userId = Objects.requireNonNull(userId);
        this.name = Objects.requireNonNull(name);
        this.licenseNumber = Objects.requireNonNull(licenseNumber);
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public static Driver create(UUID userId, String name, String licenseNumber, Clock clock) {
        return new Driver(UUID.randomUUID(), userId, name.strip(), normalizeLicenseNumber(licenseNumber),
                clock.instant());
    }

    public static Driver reconstitute(UUID id, UUID userId, String name, String licenseNumber, Instant createdAt) {
        return new Driver(id, userId, name, licenseNumber, createdAt);
    }

    public static String normalizeLicenseNumber(String licenseNumber) {
        return licenseNumber.strip().toUpperCase(Locale.ROOT);
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getName() { return name; }
    public String getLicenseNumber() { return licenseNumber; }
    public Instant getCreatedAt() { return createdAt; }
}
