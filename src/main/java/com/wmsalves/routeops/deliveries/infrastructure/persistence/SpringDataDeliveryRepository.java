package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

interface SpringDataDeliveryRepository extends JpaRepository<DeliveryEntity, UUID> {
}
