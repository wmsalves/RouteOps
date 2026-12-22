package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(name = "deliveries")
class DeliveryEntity {

    @Id
    UUID id;

    @Column(nullable = false, length = 255)
    String description;

    @Column(name = "delivery_address", nullable = false, length = 500)
    String deliveryAddress;

    @Column(name = "delivery_latitude", nullable = false, precision = 9, scale = 6)
    BigDecimal deliveryLatitude;

    @Column(name = "delivery_longitude", nullable = false, precision = 9, scale = 6)
    BigDecimal deliveryLongitude;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    DeliveryPriority priority;

    @Column(name = "weight_kg", nullable = false)
    int weightKg;

    @Column(name = "window_start", nullable = false)
    LocalTime windowStart;

    @Column(name = "window_end", nullable = false)
    LocalTime windowEnd;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    DeliveryStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "failure_reason", length = 30)
    FailureReason failureReason;

    @Column(name = "rescheduled_as")
    UUID rescheduledAs;

    @Column(name = "received_by", length = 120)
    String receivedBy;

    @Column(length = 8000)
    String signature;

    @Column(name = "delivered_at")
    Instant deliveredAt;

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
