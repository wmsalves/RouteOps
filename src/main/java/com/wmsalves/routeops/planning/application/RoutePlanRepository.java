package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface RoutePlanRepository {

    /** @throws com.wmsalves.routeops.planning.domain.exception.DeliveryAlreadyPlannedException se já planejada */
    RoutePlan save(RoutePlan routePlan);

    Optional<RoutePlan> findById(UUID id);

    Page<RoutePlan> findAll(Pageable pageable);

    Page<RoutePlan> findByDriverId(UUID driverId, Pageable pageable);

    Set<UUID> findDeliveryIdsByDriverId(UUID driverId);
}
