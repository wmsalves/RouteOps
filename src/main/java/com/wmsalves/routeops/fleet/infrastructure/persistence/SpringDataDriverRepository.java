package com.wmsalves.routeops.fleet.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.Optional;
import java.util.UUID;

interface SpringDataDriverRepository extends JpaRepository<DriverEntity, UUID> {

    Optional<DriverEntity> findByUserId(UUID userId);

    boolean existsByUserIdOrLicenseNumber(UUID userId, String licenseNumber);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<DriverEntity> findForUpdateById(UUID id);
}
