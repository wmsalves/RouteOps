package com.wmsalves.routeops.deliveries.domain.model;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotEditableException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryStatusTransitionException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

public class Delivery {

    private static final Map<DeliveryStatus, Set<DeliveryStatus>> ALLOWED_TRANSITIONS = Map.of(
            DeliveryStatus.CREATED, Set.of(DeliveryStatus.PLANNED),
            DeliveryStatus.PLANNED, Set.of(DeliveryStatus.IN_TRANSIT),
            DeliveryStatus.IN_TRANSIT, Set.of(DeliveryStatus.DELIVERED),
            DeliveryStatus.DELIVERED, Set.of(),
            DeliveryStatus.CANCELLED, Set.of()
    );

    private static final Set<DeliveryStatus> EDITABLE_STATUSES = Set.of(DeliveryStatus.CREATED, DeliveryStatus.PLANNED);

    private final UUID id;
    private String description;
    private String pickupAddress;
    private BigDecimal pickupLatitude;
    private BigDecimal pickupLongitude;
    private String deliveryAddress;
    private BigDecimal deliveryLatitude;
    private BigDecimal deliveryLongitude;
    private DeliveryPriority priority;
    private DeliveryStatus status;
    private final Instant createdAt;
    private Instant updatedAt;
    /** Definida pela persistência; fica nula até a entrega ser salva pela primeira vez. */
    private final Long version;

    private Delivery(UUID id, String description, String pickupAddress, BigDecimal pickupLatitude,
                     BigDecimal pickupLongitude, String deliveryAddress, BigDecimal deliveryLatitude,
                     BigDecimal deliveryLongitude, DeliveryPriority priority, DeliveryStatus status,
                     Instant createdAt, Instant updatedAt, Long version) {
        this.id = Objects.requireNonNull(id);
        this.description = Objects.requireNonNull(description);
        this.pickupAddress = Objects.requireNonNull(pickupAddress);
        this.pickupLatitude = Objects.requireNonNull(pickupLatitude);
        this.pickupLongitude = Objects.requireNonNull(pickupLongitude);
        this.deliveryAddress = Objects.requireNonNull(deliveryAddress);
        this.deliveryLatitude = Objects.requireNonNull(deliveryLatitude);
        this.deliveryLongitude = Objects.requireNonNull(deliveryLongitude);
        this.priority = Objects.requireNonNull(priority);
        this.status = Objects.requireNonNull(status);
        this.createdAt = Objects.requireNonNull(createdAt);
        this.updatedAt = Objects.requireNonNull(updatedAt);
        this.version = version;
    }

    public static Delivery create(String description, String pickupAddress, BigDecimal pickupLatitude,
                                  BigDecimal pickupLongitude, String deliveryAddress,
                                  BigDecimal deliveryLatitude, BigDecimal deliveryLongitude,
                                  DeliveryPriority priority, Clock clock) {
        Instant now = clock.instant();
        return new Delivery(UUID.randomUUID(), description, pickupAddress, pickupLatitude, pickupLongitude,
                deliveryAddress, deliveryLatitude, deliveryLongitude, priority, DeliveryStatus.CREATED, now, now, null);
    }

    public static Delivery reconstitute(UUID id, String description, String pickupAddress,
                                        BigDecimal pickupLatitude, BigDecimal pickupLongitude,
                                        String deliveryAddress, BigDecimal deliveryLatitude,
                                        BigDecimal deliveryLongitude, DeliveryPriority priority,
                                        DeliveryStatus status, Instant createdAt, Instant updatedAt,
                                        Long version) {
        return new Delivery(id, description, pickupAddress, pickupLatitude, pickupLongitude,
                deliveryAddress, deliveryLatitude, deliveryLongitude, priority, status, createdAt, updatedAt,
                version);
    }

    public void updateDetails(String description, String pickupAddress, BigDecimal pickupLatitude,
                              BigDecimal pickupLongitude, String deliveryAddress,
                              BigDecimal deliveryLatitude, BigDecimal deliveryLongitude,
                              DeliveryPriority priority, Clock clock) {
        if (!EDITABLE_STATUSES.contains(status)) {
            throw new DeliveryNotEditableException(status);
        }
        this.description = Objects.requireNonNull(description);
        this.pickupAddress = Objects.requireNonNull(pickupAddress);
        this.pickupLatitude = Objects.requireNonNull(pickupLatitude);
        this.pickupLongitude = Objects.requireNonNull(pickupLongitude);
        this.deliveryAddress = Objects.requireNonNull(deliveryAddress);
        this.deliveryLatitude = Objects.requireNonNull(deliveryLatitude);
        this.deliveryLongitude = Objects.requireNonNull(deliveryLongitude);
        this.priority = Objects.requireNonNull(priority);
        this.updatedAt = clock.instant();
    }

    public void changeStatus(DeliveryStatus targetStatus, Clock clock) {
        Objects.requireNonNull(targetStatus);
        if (!ALLOWED_TRANSITIONS.get(status).contains(targetStatus)) {
            throw new InvalidDeliveryStatusTransitionException(status, targetStatus);
        }
        status = targetStatus;
        updatedAt = clock.instant();
    }

    public void cancel(Clock clock) {
        if (status == DeliveryStatus.DELIVERED || status == DeliveryStatus.CANCELLED) {
            throw new InvalidDeliveryStatusTransitionException(status, DeliveryStatus.CANCELLED);
        }
        status = DeliveryStatus.CANCELLED;
        updatedAt = clock.instant();
    }

    /** Devolve a entrega à fila quando o plano dela é cancelado, única volta permitida no ciclo de vida. */
    public void release(Clock clock) {
        if (status != DeliveryStatus.PLANNED) {
            throw new InvalidDeliveryStatusTransitionException(status, DeliveryStatus.CREATED);
        }
        status = DeliveryStatus.CREATED;
        updatedAt = clock.instant();
    }

    public UUID getId() { return id; }
    public String getDescription() { return description; }
    public String getPickupAddress() { return pickupAddress; }
    public BigDecimal getPickupLatitude() { return pickupLatitude; }
    public BigDecimal getPickupLongitude() { return pickupLongitude; }
    public String getDeliveryAddress() { return deliveryAddress; }
    public BigDecimal getDeliveryLatitude() { return deliveryLatitude; }
    public BigDecimal getDeliveryLongitude() { return deliveryLongitude; }
    public DeliveryPriority getPriority() { return priority; }
    public DeliveryStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getVersion() { return version; }
}
