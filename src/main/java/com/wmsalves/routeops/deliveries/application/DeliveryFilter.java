package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;

import java.util.Set;
import java.util.UUID;

/**
 * Critérios opcionais da listagem; um valor nulo significa que o critério não é aplicado.
 * Já um conjunto de ids vazio é uma restrição real e não retorna nenhuma entrega.
 */
public record DeliveryFilter(DeliveryStatus status, DeliveryPriority priority, Set<UUID> ids) {

    public DeliveryFilter(DeliveryStatus status, DeliveryPriority priority) {
        this(status, priority, null);
    }

    DeliveryFilter restrictedTo(Set<UUID> allowedIds) {
        return new DeliveryFilter(status, priority, allowedIds);
    }
}
