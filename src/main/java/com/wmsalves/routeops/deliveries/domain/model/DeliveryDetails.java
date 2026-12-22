package com.wmsalves.routeops.deliveries.domain.model;

import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryDetailsException;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.Objects;

/** O que o operador informa sobre a entrega. A janela é o intervalo em que o destinatário pode receber. */
public record DeliveryDetails(
        String description,
        String address,
        BigDecimal latitude,
        BigDecimal longitude,
        DeliveryPriority priority,
        int weightKg,
        LocalTime windowStart,
        LocalTime windowEnd
) {

    public static final LocalTime DEFAULT_WINDOW_START = LocalTime.of(8, 0);
    public static final LocalTime DEFAULT_WINDOW_END = LocalTime.of(18, 0);

    public DeliveryDetails {
        Objects.requireNonNull(description);
        Objects.requireNonNull(address);
        Objects.requireNonNull(latitude);
        Objects.requireNonNull(longitude);
        Objects.requireNonNull(priority);
        Objects.requireNonNull(windowStart);
        Objects.requireNonNull(windowEnd);
        if (weightKg <= 0) {
            throw new InvalidDeliveryDetailsException("The delivery weight must be positive");
        }
        if (!windowStart.isBefore(windowEnd)) {
            throw new InvalidDeliveryDetailsException("The delivery window must start before it ends");
        }
    }
}
