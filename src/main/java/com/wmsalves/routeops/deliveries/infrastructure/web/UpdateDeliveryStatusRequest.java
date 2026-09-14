package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateDeliveryStatusRequest(@NotNull DeliveryStatus status) {
}
