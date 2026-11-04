package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;

/** Critérios opcionais da listagem; um valor nulo significa que o critério não é aplicado. */
public record DeliveryFilter(DeliveryStatus status, DeliveryPriority priority) {
}
