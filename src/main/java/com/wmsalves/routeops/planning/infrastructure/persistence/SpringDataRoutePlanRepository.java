package com.wmsalves.routeops.planning.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

interface SpringDataRoutePlanRepository extends JpaRepository<RoutePlanEntity, UUID> {

    Page<RoutePlanEntity> findByDriverId(UUID driverId, Pageable pageable);

    List<RoutePlanEntity> findByPlannedDateOrderByCreatedAt(LocalDate plannedDate);

    @Query("""
            select deliveryId from RoutePlanEntity plan join plan.deliveryIds deliveryId
            where plan.driverId = :driverId
            and plan.status <> com.wmsalves.routeops.planning.domain.model.RoutePlanStatus.CANCELLED
            """)
    List<UUID> findActiveDeliveryIdsByDriverId(@Param("driverId") UUID driverId);
}
