package com.wmsalves.routeops.fleet.infrastructure.persistence;

import com.wmsalves.routeops.fleet.application.DriverRepository;
import com.wmsalves.routeops.fleet.domain.exception.DriverAlreadyRegisteredException;
import com.wmsalves.routeops.fleet.domain.model.Driver;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
class PostgresDriverRepository implements DriverRepository {

    private final SpringDataDriverRepository repository;

    PostgresDriverRepository(SpringDataDriverRepository repository) {
        this.repository = repository;
    }

    @Override
    public Driver save(Driver driver) {
        DriverEntity entity = new DriverEntity();
        entity.id = driver.getId();
        entity.userId = driver.getUserId();
        entity.name = driver.getName();
        entity.licenseNumber = driver.getLicenseNumber();
        entity.createdAt = driver.getCreatedAt();
        try {
            return toDomain(repository.saveAndFlush(entity));
        } catch (DataIntegrityViolationException exception) {
            throw new DriverAlreadyRegisteredException();
        }
    }

    @Override
    public Optional<Driver> findById(UUID id) {
        return repository.findById(id).map(PostgresDriverRepository::toDomain);
    }

    @Override
    public Optional<Driver> findByUserId(UUID userId) {
        return repository.findByUserId(userId).map(PostgresDriverRepository::toDomain);
    }

    @Override
    public boolean existsByUserIdOrLicenseNumber(UUID userId, String licenseNumber) {
        return repository.existsByUserIdOrLicenseNumber(userId, licenseNumber);
    }

    @Override
    public Optional<Driver> findByIdForUpdate(UUID id) {
        return repository.findForUpdateById(id).map(PostgresDriverRepository::toDomain);
    }

    @Override
    public Page<Driver> findAll(Pageable pageable) {
        return repository.findAll(pageable).map(PostgresDriverRepository::toDomain);
    }

    private static Driver toDomain(DriverEntity entity) {
        return Driver.reconstitute(entity.id, entity.userId, entity.name, entity.licenseNumber, entity.createdAt);
    }
}
