package com.wmsalves.routeops.fleet.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.Optional;
import java.util.UUID;

interface SpringDataVehicleRepository extends JpaRepository<VehicleEntity, UUID> {

    boolean existsByPlate(String plate);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<VehicleEntity> findForUpdateById(UUID id);
}
