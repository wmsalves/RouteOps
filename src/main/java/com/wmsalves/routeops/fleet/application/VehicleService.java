package com.wmsalves.routeops.fleet.application;

import com.wmsalves.routeops.fleet.domain.exception.VehicleAlreadyRegisteredException;
import com.wmsalves.routeops.fleet.domain.exception.VehicleNotFoundException;
import com.wmsalves.routeops.fleet.domain.model.Vehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.UUID;

@Service
public class VehicleService {

    private final VehicleRepository repository;
    private final Clock clock;

    public VehicleService(VehicleRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional
    public Vehicle create(String plate, String model, int capacityKg) {
        Vehicle vehicle = Vehicle.create(plate, model, capacityKg, clock);
        if (repository.existsByPlate(vehicle.getPlate())) {
            throw new VehicleAlreadyRegisteredException(vehicle.getPlate());
        }
        return repository.save(vehicle);
    }

    @Transactional(readOnly = true)
    public Vehicle get(UUID id) {
        return repository.findById(id).orElseThrow(() -> new VehicleNotFoundException(id));
    }

    /** Segura o veículo até o fim da transação, para dois planos não o reservarem ao mesmo tempo. */
    @Transactional
    public Vehicle getForPlanning(UUID id) {
        return repository.findByIdForUpdate(id).orElseThrow(() -> new VehicleNotFoundException(id));
    }

    @Transactional(readOnly = true)
    public Page<Vehicle> list(Pageable pageable) {
        return repository.findAll(pageable);
    }
}
