package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryActionNotAllowedException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotFoundException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryVersionConflictException;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.deliveries.domain.model.ProofOfDelivery;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class DeliveryService {

    private final DeliveryRepository repository;
    private final AssignedDeliveries assignedDeliveries;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public DeliveryService(DeliveryRepository repository, AssignedDeliveries assignedDeliveries,
                           ApplicationEventPublisher events, Clock clock) {
        this.repository = repository;
        this.assignedDeliveries = assignedDeliveries;
        this.events = events;
        this.clock = clock;
    }

    @Transactional
    public Delivery create(CreateDeliveryCommand command) {
        Delivery delivery = Delivery.create(command.details(), clock);
        return repository.save(delivery);
    }

    @Transactional(readOnly = true)
    public Page<Delivery> list(DeliveryFilter filter, Pageable pageable, DeliveryAccess access) {
        DeliveryFilter effectiveFilter = access.isRestricted()
                ? filter.restrictedTo(assignedDeliveries.forUser(access.restrictedToUserId()))
                : filter;
        return repository.findAll(effectiveFilter, pageable);
    }

    @Transactional(readOnly = true)
    public Delivery get(UUID id, DeliveryAccess access) {
        ensureReachable(id, access);
        return findOrThrow(id);
    }

    @Transactional
    public Delivery update(UUID id, UpdateDeliveryCommand command) {
        Delivery delivery = findOrThrow(id);
        if (delivery.getVersion() != command.expectedVersion()) {
            throw new DeliveryVersionConflictException(id, command.expectedVersion(), delivery.getVersion());
        }
        delivery.updateDetails(command.details(), clock);
        return repository.save(delivery);
    }

    /**
     * Avanço pedido por uma pessoa. PLANNED fica de fora porque só a criação de um plano pode planejar uma entrega:
     * sem um plano, ela ficaria fora da fila e não entraria em nenhum outro. DELIVERED também, porque exige comprovante.
     */
    @Transactional
    public Delivery changeStatus(UUID id, DeliveryStatus targetStatus, DeliveryAccess access) {
        ensureReachable(id, access);
        if (targetStatus == DeliveryStatus.PLANNED) {
            throw new DeliveryActionNotAllowedException("A delivery is planned only by creating a route plan");
        }
        if (targetStatus == DeliveryStatus.DELIVERED) {
            throw new DeliveryActionNotAllowedException("A delivery is completed only with a proof of delivery");
        }
        Delivery delivery = findOrThrow(id);
        delivery.changeStatus(targetStatus, clock);
        return delivery.getStatus().isFinished() ? saveFinished(delivery) : repository.save(delivery);
    }

    /** Reserva a entrega para um plano; chamado apenas pelo módulo de planejamento. */
    @Transactional
    public Delivery plan(UUID id) {
        Delivery delivery = findOrThrow(id);
        delivery.changeStatus(DeliveryStatus.PLANNED, clock);
        return repository.save(delivery);
    }

    @Transactional
    public Delivery deliver(UUID id, String receivedBy, String signature, DeliveryAccess access) {
        return deliver(id, new ProofOfDelivery(receivedBy, signature, clock.instant()), access);
    }

    /** Para quem já sabe a hora do recebimento. */
    @Transactional
    public Delivery deliver(UUID id, ProofOfDelivery proof, DeliveryAccess access) {
        ensureReachable(id, access);
        Delivery delivery = findOrThrow(id);
        delivery.deliver(proof, clock);
        return saveFinished(delivery);
    }

    @Transactional
    public Delivery fail(UUID id, FailureReason reason, DeliveryAccess access) {
        ensureReachable(id, access);
        Delivery delivery = findOrThrow(id);
        delivery.fail(reason, clock);
        return saveFinished(delivery);
    }

    /** Devolve a nova tentativa, que entra na fila como qualquer entrega criada. */
    @Transactional
    public Delivery reschedule(UUID id) {
        Delivery failed = findOrThrow(id);
        Delivery retry = repository.save(failed.reschedule(clock));
        repository.save(failed);
        return retry;
    }

    /** Devolve as entregas na ordem dos ids recebidos. */
    @Transactional(readOnly = true)
    public List<Delivery> getAll(List<UUID> ids) {
        Map<UUID, Delivery> byId = repository.findAllById(ids).stream()
                .collect(Collectors.toMap(Delivery::getId, Function.identity()));
        return ids.stream()
                .map(id -> Optional.ofNullable(byId.get(id)).orElseThrow(() -> new DeliveryNotFoundException(id)))
                .toList();
    }

    @Transactional
    public Delivery release(UUID id) {
        Delivery delivery = findOrThrow(id);
        delivery.release(clock);
        return repository.save(delivery);
    }

    @Transactional
    public Delivery cancel(UUID id) {
        Delivery delivery = findOrThrow(id);
        delivery.cancel(clock);
        return saveFinished(delivery);
    }

    private Delivery saveFinished(Delivery delivery) {
        Delivery saved = repository.save(delivery);
        events.publishEvent(new DeliveryFinished(saved));
        return saved;
    }

    /** Responde como "não encontrada" para não revelar a um motorista quais outras entregas existem. */
    private void ensureReachable(UUID id, DeliveryAccess access) {
        if (access.isRestricted() && !assignedDeliveries.forUser(access.restrictedToUserId()).contains(id)) {
            throw new DeliveryNotFoundException(id);
        }
    }

    private Delivery findOrThrow(UUID id) {
        return repository.findById(id).orElseThrow(() -> new DeliveryNotFoundException(id));
    }
}
