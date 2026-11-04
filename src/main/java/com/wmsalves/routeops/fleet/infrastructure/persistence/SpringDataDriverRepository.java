package com.wmsalves.routeops.fleet.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

interface SpringDataDriverRepository extends JpaRepository<DriverEntity, UUID> {

    Optional<DriverEntity> findByUserId(UUID userId);

    boolean existsByUserIdOrLicenseNumber(UUID userId, String licenseNumber);
}
