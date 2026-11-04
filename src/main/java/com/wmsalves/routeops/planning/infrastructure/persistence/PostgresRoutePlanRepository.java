package com.wmsalves.routeops.planning.infrastructure.persistence;

import com.wmsalves.routeops.planning.application.RoutePlanRepository;
import com.wmsalves.routeops.planning.domain.exception.DeliveryAlreadyPlannedException;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
class PostgresRoutePlanRepository implements RoutePlanRepository {

    private final SpringDataRoutePlanRepository repository;

    PostgresRoutePlanRepository(SpringDataRoutePlanRepository repository) {
        this.repository = repository;
    }

    @Override
    public RoutePlan save(RoutePlan plan) {
        RoutePlanEntity entity = new RoutePlanEntity();
        entity.id = plan.getId();
        entity.driverId = plan.getDriverId();
        entity.vehicleId = plan.getVehicleId();
        entity.plannedDate = plan.getPlannedDate();
        entity.deliveryIds = new ArrayList<>(plan.getDeliveryIds());
        entity.createdAt = plan.getCreatedAt();
        try {
            return toDomain(repository.saveAndFlush(entity));
        } catch (DataIntegrityViolationException exception) {
            // A restrição única garante que a entrega não entre em dois planos, mesmo com pedidos simultâneos.
            throw new DeliveryAlreadyPlannedException();
        }
    }

    @Override
    public Optional<RoutePlan> findById(UUID id) {
        return repository.findById(id).map(PostgresRoutePlanRepository::toDomain);
    }

    @Override
    public Page<RoutePlan> findAll(Pageable pageable) {
        return repository.findAll(pageable).map(PostgresRoutePlanRepository::toDomain);
    }

    @Override
    public Page<RoutePlan> findByDriverId(UUID driverId, Pageable pageable) {
        return repository.findByDriverId(driverId, pageable).map(PostgresRoutePlanRepository::toDomain);
    }

    @Override
    public Set<UUID> findDeliveryIdsByDriverId(UUID driverId) {
        return Set.copyOf(repository.findDeliveryIdsByDriverId(driverId));
    }

    private static RoutePlan toDomain(RoutePlanEntity entity) {
        return RoutePlan.reconstitute(entity.id, entity.driverId, entity.vehicleId, entity.plannedDate,
                entity.deliveryIds, entity.createdAt);
    }
}
