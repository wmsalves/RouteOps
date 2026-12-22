package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;

final class DeliveryPersistenceMapper {

    private DeliveryPersistenceMapper() {
    }

    static DeliveryEntity toEntity(Delivery delivery) {
        DeliveryDetails details = delivery.getDetails();
        DeliveryEntity entity = new DeliveryEntity();
        entity.id = delivery.getId();
        entity.description = details.description();
        entity.deliveryAddress = details.address();
        entity.deliveryLatitude = details.latitude();
        entity.deliveryLongitude = details.longitude();
        entity.priority = details.priority();
        entity.weightKg = details.weightKg();
        entity.windowStart = details.windowStart();
        entity.windowEnd = details.windowEnd();
        entity.status = delivery.getStatus();
        entity.failureReason = delivery.getFailureReason();
        entity.rescheduledAs = delivery.getRescheduledAs();
        entity.createdAt = delivery.getCreatedAt();
        entity.updatedAt = delivery.getUpdatedAt();
        entity.version = delivery.getVersion();
        return entity;
    }

    static Delivery toDomain(DeliveryEntity entity) {
        DeliveryDetails details = new DeliveryDetails(entity.description, entity.deliveryAddress,
                entity.deliveryLatitude, entity.deliveryLongitude, entity.priority, entity.weightKg,
                entity.windowStart, entity.windowEnd);
        return Delivery.reconstitute(entity.id, details, entity.status, entity.failureReason,
                entity.rescheduledAs, entity.createdAt, entity.updatedAt, entity.version);
    }
}
