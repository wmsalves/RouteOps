package com.wmsalves.routeops.fleet.application;

import com.wmsalves.routeops.fleet.domain.model.Driver;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;
import java.util.UUID;

public interface DriverRepository {

    /** @throws com.wmsalves.routeops.fleet.domain.exception.DriverAlreadyRegisteredException se já existir */
    Driver save(Driver driver);

    Optional<Driver> findById(UUID id);

    Optional<Driver> findByIdForUpdate(UUID id);

    Optional<Driver> findByUserId(UUID userId);

    boolean existsByUserIdOrLicenseNumber(UUID userId, String licenseNumber);

    Page<Driver> findAll(Pageable pageable);
}
