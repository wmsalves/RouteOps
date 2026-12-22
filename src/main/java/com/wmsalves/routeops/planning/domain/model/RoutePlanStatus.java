package com.wmsalves.routeops.planning.domain.model;

public enum RoutePlanStatus {
    PLANNED,
    IN_PROGRESS,
    COMPLETED,
    CANCELLED;

    /** Um plano aberto ocupa o motorista e o veículo na data dele. */
    public boolean isOpen() {
        return this == PLANNED || this == IN_PROGRESS;
    }
}
