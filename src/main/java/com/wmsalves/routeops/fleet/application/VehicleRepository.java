package com.wmsalves.routeops.fleet.application;

import com.wmsalves.routeops.fleet.domain.model.Vehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;
import java.util.UUID;

public interface VehicleRepository {

    /** @throws com.wmsalves.routeops.fleet.domain.exception.VehicleAlreadyRegisteredException se já existir */
    Vehicle save(Vehicle vehicle);

    Optional<Vehicle> findById(UUID id);

    Optional<Vehicle> findByIdForUpdate(UUID id);

    boolean existsByPlate(String normalizedPlate);

    Page<Vehicle> findAll(Pageable pageable);
}
