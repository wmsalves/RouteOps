package com.wmsalves.routeops.fleet.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

interface SpringDataVehicleRepository extends JpaRepository<VehicleEntity, UUID> {

    boolean existsByPlate(String plate);
}
