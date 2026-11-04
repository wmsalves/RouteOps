package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;

final class DeliveryPersistenceMapper {

    private DeliveryPersistenceMapper() {
    }

    static DeliveryEntity toEntity(Delivery delivery) {
        DeliveryEntity entity = new DeliveryEntity();
        entity.id = delivery.getId();
        entity.description = delivery.getDescription();
        entity.pickupAddress = delivery.getPickupAddress();
        entity.pickupLatitude = delivery.getPickupLatitude();
        entity.pickupLongitude = delivery.getPickupLongitude();
        entity.deliveryAddress = delivery.getDeliveryAddress();
        entity.deliveryLatitude = delivery.getDeliveryLatitude();
        entity.deliveryLongitude = delivery.getDeliveryLongitude();
        entity.priority = delivery.getPriority();
        entity.status = delivery.getStatus();
        entity.createdAt = delivery.getCreatedAt();
        entity.updatedAt = delivery.getUpdatedAt();
        entity.version = delivery.getVersion();
        return entity;
    }

    static Delivery toDomain(DeliveryEntity entity) {
        return Delivery.reconstitute(entity.id, entity.description, entity.pickupAddress,
                entity.pickupLatitude, entity.pickupLongitude, entity.deliveryAddress,
                entity.deliveryLatitude, entity.deliveryLongitude, entity.priority, entity.status,
                entity.createdAt, entity.updatedAt, entity.version);
    }
}
