package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.ProofOfDelivery;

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
        ProofOfDelivery proof = delivery.getProof();
        if (proof != null) {
            entity.receivedBy = proof.receivedBy();
            entity.signature = proof.signature();
            entity.deliveredAt = proof.deliveredAt();
        }
        entity.createdAt = delivery.getCreatedAt();
        entity.updatedAt = delivery.getUpdatedAt();
        entity.version = delivery.getVersion();
        return entity;
    }

    static Delivery toDomain(DeliveryEntity entity) {
        DeliveryDetails details = new DeliveryDetails(entity.description, entity.deliveryAddress,
                entity.deliveryLatitude, entity.deliveryLongitude, entity.priority, entity.weightKg,
                entity.windowStart, entity.windowEnd);
        ProofOfDelivery proof = entity.receivedBy == null ? null
                : new ProofOfDelivery(entity.receivedBy, entity.signature, entity.deliveredAt);
        return Delivery.reconstitute(entity.id, details, entity.status, entity.failureReason,
                entity.rescheduledAs, proof, entity.createdAt, entity.updatedAt, entity.version);
    }
}
