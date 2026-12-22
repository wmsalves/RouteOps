package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface RoutePlanRepository {

    RoutePlan save(RoutePlan routePlan);

    Optional<RoutePlan> findById(UUID id);

    Page<RoutePlan> findAll(Pageable pageable);

    Page<RoutePlan> findByDriverId(UUID driverId, Pageable pageable);

    List<RoutePlan> findByPlannedDate(LocalDate plannedDate);

    /** Considera apenas planos não cancelados: um cancelamento retira o acesso do motorista. */
    Set<UUID> findActiveDeliveryIdsByDriverId(UUID driverId);
}
