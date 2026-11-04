package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.UUID;

interface SpringDataDeliveryRepository extends JpaRepository<DeliveryEntity, UUID>,
        JpaSpecificationExecutor<DeliveryEntity> {
}
