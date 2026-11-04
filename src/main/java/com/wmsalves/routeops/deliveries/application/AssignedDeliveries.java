package com.wmsalves.routeops.deliveries.application;

import java.util.Set;
import java.util.UUID;

/** Porta implementada pelo módulo de planejamento, para este módulo não depender dele. */
public interface AssignedDeliveries {

    Set<UUID> forUser(UUID userId);
}
