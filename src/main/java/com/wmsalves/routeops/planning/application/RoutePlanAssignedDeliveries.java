package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.deliveries.application.AssignedDeliveries;
import com.wmsalves.routeops.fleet.application.DriverRepository;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.UUID;

@Component
class RoutePlanAssignedDeliveries implements AssignedDeliveries {

    private final DriverRepository driverRepository;
    private final RoutePlanRepository routePlanRepository;

    RoutePlanAssignedDeliveries(DriverRepository driverRepository, RoutePlanRepository routePlanRepository) {
        this.driverRepository = driverRepository;
        this.routePlanRepository = routePlanRepository;
    }

    @Override
    public Set<UUID> forUser(UUID userId) {
        return driverRepository.findByUserId(userId)
                .map(driver -> routePlanRepository.findActiveDeliveryIdsByDriverId(driver.getId()))
                .orElse(Set.of());
    }
}
