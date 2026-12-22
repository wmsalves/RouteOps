package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.application.UpdateDeliveryCommand;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.Objects;

/** A janela é opcional: sem ela, vale o horário comercial padrão. */
public record UpdateDeliveryRequest(
        @NotBlank @Size(max = 255) String description,
        @NotBlank @Size(max = 500) String deliveryAddress,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") @Digits(integer = 2, fraction = 6)
        BigDecimal deliveryLatitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") @Digits(integer = 3, fraction = 6)
        BigDecimal deliveryLongitude,
        @NotNull DeliveryPriority priority,
        @NotNull @Positive @Max(50_000) Integer weightKg,
        LocalTime windowStart,
        LocalTime windowEnd,
        @NotNull @PositiveOrZero Long version
) {

    UpdateDeliveryCommand toCommand() {
        DeliveryDetails details = new DeliveryDetails(description, deliveryAddress, deliveryLatitude,
                deliveryLongitude, priority, weightKg,
                Objects.requireNonNullElse(windowStart, DeliveryDetails.DEFAULT_WINDOW_START),
                Objects.requireNonNullElse(windowEnd, DeliveryDetails.DEFAULT_WINDOW_END));
        return new UpdateDeliveryCommand(details, version);
    }
}
