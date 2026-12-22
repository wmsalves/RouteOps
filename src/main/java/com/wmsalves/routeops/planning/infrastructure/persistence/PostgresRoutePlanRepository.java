package com.wmsalves.routeops.planning.infrastructure.persistence;

import com.wmsalves.routeops.planning.application.RoutePlanRepository;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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
        entity.stops = plan.getStops().stream()
                .map(stop -> new RoutePlanStop(stop.deliveryId(), stop.plannedArrival()))
                .collect(Collectors.toCollection(ArrayList::new));
        entity.distanceKm = plan.getDistanceKm();
        entity.status = plan.getStatus();
        entity.createdAt = plan.getCreatedAt();
        entity.updatedAt = plan.getUpdatedAt();
        entity.version = plan.getVersion();
        return toDomain(repository.saveAndFlush(entity));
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
    public List<RoutePlan> findByPlannedDate(LocalDate plannedDate) {
        return repository.findByPlannedDateOrderByCreatedAt(plannedDate).stream()
                .map(PostgresRoutePlanRepository::toDomain).toList();
    }

    @Override
    public Optional<RoutePlan> findActiveByDeliveryId(UUID deliveryId) {
        return repository.findActiveByDeliveryId(deliveryId).map(PostgresRoutePlanRepository::toDomain);
    }

    @Override
    public Set<UUID> findActiveDeliveryIdsByDriverId(UUID driverId) {
        return Set.copyOf(repository.findActiveDeliveryIdsByDriverId(driverId));
    }

    private static RoutePlan toDomain(RoutePlanEntity entity) {
        return RoutePlan.reconstitute(entity.id, entity.driverId, entity.vehicleId, entity.plannedDate,
                entity.stops.stream().map(stop -> new PlannedStop(stop.deliveryId(), stop.plannedArrival())).toList(),
                entity.distanceKm, entity.status, entity.createdAt, entity.updatedAt, entity.version);
    }
}
