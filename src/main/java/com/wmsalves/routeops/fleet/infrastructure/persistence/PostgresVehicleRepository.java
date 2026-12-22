package com.wmsalves.routeops.fleet.infrastructure.persistence;

import com.wmsalves.routeops.fleet.application.VehicleRepository;
import com.wmsalves.routeops.fleet.domain.exception.VehicleAlreadyRegisteredException;
import com.wmsalves.routeops.fleet.domain.model.Vehicle;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
class PostgresVehicleRepository implements VehicleRepository {

    private final SpringDataVehicleRepository repository;

    PostgresVehicleRepository(SpringDataVehicleRepository repository) {
        this.repository = repository;
    }

    @Override
    public Vehicle save(Vehicle vehicle) {
        VehicleEntity entity = new VehicleEntity();
        entity.id = vehicle.getId();
        entity.plate = vehicle.getPlate();
        entity.model = vehicle.getModel();
        entity.capacityKg = vehicle.getCapacityKg();
        entity.createdAt = vehicle.getCreatedAt();
        try {
            return toDomain(repository.saveAndFlush(entity));
        } catch (DataIntegrityViolationException exception) {
            throw new VehicleAlreadyRegisteredException(vehicle.getPlate());
        }
    }

    @Override
    public Optional<Vehicle> findById(UUID id) {
        return repository.findById(id).map(PostgresVehicleRepository::toDomain);
    }

    @Override
    public boolean existsByPlate(String normalizedPlate) {
        return repository.existsByPlate(normalizedPlate);
    }

    @Override
    public Optional<Vehicle> findByIdForUpdate(UUID id) {
        return repository.findForUpdateById(id).map(PostgresVehicleRepository::toDomain);
    }

    @Override
    public Page<Vehicle> findAll(Pageable pageable) {
        return repository.findAll(pageable).map(PostgresVehicleRepository::toDomain);
    }

    private static Vehicle toDomain(VehicleEntity entity) {
        return Vehicle.reconstitute(entity.id, entity.plate, entity.model, entity.capacityKg, entity.createdAt);
    }
}
