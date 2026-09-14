package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import com.wmsalves.routeops.deliveries.application.DeliveryRepository;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
class PostgresDeliveryRepository implements DeliveryRepository {

    private final SpringDataDeliveryRepository repository;

    PostgresDeliveryRepository(SpringDataDeliveryRepository repository) {
        this.repository = repository;
    }

    @Override
    public Delivery save(Delivery delivery) {
        return DeliveryPersistenceMapper.toDomain(repository.save(DeliveryPersistenceMapper.toEntity(delivery)));
    }

    @Override
    public Optional<Delivery> findById(UUID id) {
        return repository.findById(id).map(DeliveryPersistenceMapper::toDomain);
    }

    @Override
    public Page<Delivery> findAll(Pageable pageable) {
        return repository.findAll(pageable).map(DeliveryPersistenceMapper::toDomain);
    }
}
