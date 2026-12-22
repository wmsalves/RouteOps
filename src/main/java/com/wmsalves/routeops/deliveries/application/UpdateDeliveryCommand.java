package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;

public record UpdateDeliveryCommand(DeliveryDetails details, long expectedVersion) {
}
