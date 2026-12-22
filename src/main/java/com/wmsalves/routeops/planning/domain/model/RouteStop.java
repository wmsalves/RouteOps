package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;

import java.time.LocalTime;
import java.util.UUID;

/** Uma entrega vista pelo planejamento: onde fica, com que urgência e em que intervalo pode ser recebida. */
public record RouteStop(UUID deliveryId, GeoPoint location, DeliveryPriority priority, int weightKg,
                        LocalTime windowStart, LocalTime windowEnd) {
}
