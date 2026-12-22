package com.wmsalves.routeops.deliveries.domain.model;

public enum DeliveryStatus {
    CREATED,
    PLANNED,
    IN_TRANSIT,
    DELIVERED,
    FAILED,
    CANCELLED;

    /** Uma entrega encerrada não impede a conclusão do plano dela. */
    public boolean isFinished() {
        return this == DELIVERED || this == FAILED || this == CANCELLED;
    }
}
