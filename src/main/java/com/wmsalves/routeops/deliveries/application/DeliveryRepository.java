package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DeliveryRepository {

    Delivery save(Delivery delivery);

    Optional<Delivery> findById(UUID id);

    List<Delivery> findAllById(Collection<UUID> ids);

    Page<Delivery> findAll(DeliveryFilter filter, Pageable pageable);
}
