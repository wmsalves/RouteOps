package com.wmsalves.routeops.deliveries.infrastructure.persistence;

import com.wmsalves.routeops.deliveries.application.DeliveryFilter;
import com.wmsalves.routeops.deliveries.application.DeliveryRepository;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
class PostgresDeliveryRepository implements DeliveryRepository {

    private final SpringDataDeliveryRepository repository;

    PostgresDeliveryRepository(SpringDataDeliveryRepository repository) {
        this.repository = repository;
    }

    /**
     * Faz o flush imediatamente para que a entrega retornada traga a versão já incrementada e uma
     * escrita desatualizada falhe aqui, e não no commit, depois de a resposta ter sido montada.
     */
    @Override
    public Delivery save(Delivery delivery) {
        return DeliveryPersistenceMapper.toDomain(repository.saveAndFlush(DeliveryPersistenceMapper.toEntity(delivery)));
    }

    @Override
    public Optional<Delivery> findById(UUID id) {
        return repository.findById(id).map(DeliveryPersistenceMapper::toDomain);
    }

    @Override
    public List<Delivery> findAllById(Collection<UUID> ids) {
        return repository.findAllById(ids).stream().map(DeliveryPersistenceMapper::toDomain).toList();
    }

    @Override
    public Page<Delivery> findAll(DeliveryFilter filter, Pageable pageable) {
        return repository.findAll(matching(filter), pageable).map(DeliveryPersistenceMapper::toDomain);
    }

    private static Specification<DeliveryEntity> matching(DeliveryFilter filter) {
        return (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (filter.status() != null) {
                predicates.add(builder.equal(root.get("status"), filter.status()));
            }
            if (filter.priority() != null) {
                predicates.add(builder.equal(root.get("priority"), filter.priority()));
            }
            if (filter.ids() != null) {
                predicates.add(filter.ids().isEmpty() ? builder.disjunction() : root.get("id").in(filter.ids()));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
