package com.wmsalves.routeops.fleet.domain.model;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

public class Vehicle {

    private final UUID id;
    private final String plate;
    private final String model;
    private final int capacityKg;
    private final Instant createdAt;

    private Vehicle(UUID id, String plate, String model, int capacityKg, Instant createdAt) {
        this.id = Objects.requireNonNull(id);
        this.plate = Objects.requireNonNull(plate);
        this.model = Objects.requireNonNull(model);
        this.capacityKg = capacityKg;
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public static Vehicle create(String plate, String model, int capacityKg, Clock clock) {
        return new Vehicle(UUID.randomUUID(), normalizePlate(plate), model.strip(), capacityKg, clock.instant());
    }

    public static Vehicle reconstitute(UUID id, String plate, String model, int capacityKg, Instant createdAt) {
        return new Vehicle(id, plate, model, capacityKg, createdAt);
    }

    /** Remove hífen e espaços, para "abc-1d23" e "ABC1D23" serem a mesma placa. */
    public static String normalizePlate(String plate) {
        return plate.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
    }

    public UUID getId() { return id; }
    public String getPlate() { return plate; }
    public String getModel() { return model; }
    public int getCapacityKg() { return capacityKg; }
    public Instant getCreatedAt() { return createdAt; }
}
