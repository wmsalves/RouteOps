package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "deliveries")
class DeliveryEntity {

    @Id
    UUID id;

    @Column(nullable = false, length = 255)
    String description;

    @Column(name = "pickup_address", nullable = false, length = 500)
    String pickupAddress;

    @Column(name = "pickup_latitude", nullable = false, precision = 9, scale = 6)
    BigDecimal pickupLatitude;

    @Column(name = "pickup_longitude", nullable = false, precision = 9, scale = 6)
    BigDecimal pickupLongitude;

    @Column(name = "delivery_address", nullable = false, length = 500)
    String deliveryAddress;

    @Column(name = "delivery_latitude", nullable = false, precision = 9, scale = 6)
    BigDecimal deliveryLatitude;

    @Column(name = "delivery_longitude", nullable = false, precision = 9, scale = 6)
    BigDecimal deliveryLongitude;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    DeliveryPriority priority;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    DeliveryStatus status;

    @Column(name = "created_at", nullable = false, updatable = false)
    Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    Instant updatedAt;

    @Version
    @Column(nullable = false)
    Long version;

    protected DeliveryEntity() {
    }
}
