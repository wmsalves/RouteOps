package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.application.UpdateDeliveryCommand;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateDeliveryRequest(
        @NotBlank @Size(max = 255) String description,
        @NotBlank @Size(max = 500) String pickupAddress,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") @Digits(integer = 2, fraction = 6)
        BigDecimal pickupLatitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") @Digits(integer = 3, fraction = 6)
        BigDecimal pickupLongitude,
        @NotBlank @Size(max = 500) String deliveryAddress,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") @Digits(integer = 2, fraction = 6)
        BigDecimal deliveryLatitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") @Digits(integer = 3, fraction = 6)
        BigDecimal deliveryLongitude,
        @NotNull DeliveryPriority priority,
        @NotNull @PositiveOrZero Long version
) {
    UpdateDeliveryCommand toCommand() {
        return new UpdateDeliveryCommand(description, pickupAddress, pickupLatitude, pickupLongitude,
                deliveryAddress, deliveryLatitude, deliveryLongitude, priority, version);
    }
}
