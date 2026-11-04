package com.wmsalves.routeops.deliveries.application;

import java.util.UUID;

/** Define quais entregas uma operação pode alcançar; um motorista só alcança as atribuídas a ele. */
public record DeliveryAccess(UUID restrictedToUserId) {

    private static final DeliveryAccess UNRESTRICTED = new DeliveryAccess(null);

    public static DeliveryAccess unrestricted() {
        return UNRESTRICTED;
    }

    public static DeliveryAccess restrictedTo(UUID userId) {
        return new DeliveryAccess(userId);
    }

    boolean isRestricted() {
        return restrictedToUserId != null;
    }
}
