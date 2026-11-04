package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotFoundException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryVersionConflictException;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.UUID;

@Service
public class DeliveryService {

    private final DeliveryRepository repository;
    private final Clock clock;

    public DeliveryService(DeliveryRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional
    public Delivery create(CreateDeliveryCommand command) {
        Delivery delivery = Delivery.create(command.description(), command.pickupAddress(),
                command.pickupLatitude(), command.pickupLongitude(), command.deliveryAddress(),
                command.deliveryLatitude(), command.deliveryLongitude(), command.priority(), clock);
        return repository.save(delivery);
    }

    @Transactional(readOnly = true)
    public Page<Delivery> list(DeliveryFilter filter, Pageable pageable) {
        return repository.findAll(filter, pageable);
    }

    @Transactional(readOnly = true)
    public Delivery get(UUID id) {
        return findOrThrow(id);
    }

    @Transactional
    public Delivery update(UUID id, UpdateDeliveryCommand command) {
        Delivery delivery = findOrThrow(id);
        if (delivery.getVersion() != command.expectedVersion()) {
            throw new DeliveryVersionConflictException(id, command.expectedVersion(), delivery.getVersion());
        }
        delivery.updateDetails(command.description(), command.pickupAddress(), command.pickupLatitude(),
                command.pickupLongitude(), command.deliveryAddress(), command.deliveryLatitude(),
                command.deliveryLongitude(), command.priority(), clock);
        return repository.save(delivery);
    }

    @Transactional
    public Delivery changeStatus(UUID id, DeliveryStatus targetStatus) {
        Delivery delivery = findOrThrow(id);
        delivery.changeStatus(targetStatus, clock);
        return repository.save(delivery);
    }

    @Transactional
    public Delivery cancel(UUID id) {
        Delivery delivery = findOrThrow(id);
        delivery.cancel(clock);
        return repository.save(delivery);
    }

    private Delivery findOrThrow(UUID id) {
        return repository.findById(id).orElseThrow(() -> new DeliveryNotFoundException(id));
    }
}
