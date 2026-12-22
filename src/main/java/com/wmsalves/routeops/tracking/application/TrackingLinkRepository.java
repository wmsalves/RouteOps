package com.wmsalves.routeops.tracking.application;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface TrackingLinkRepository {

    /** Guarda o código, ou devolve o que a entrega já tinha, mesmo com dois pedidos ao mesmo tempo. */
    String findOrCreate(UUID deliveryId, String code, Instant createdAt);

    Optional<UUID> findDeliveryId(String code);
}
