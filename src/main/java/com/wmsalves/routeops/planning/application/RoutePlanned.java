package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.planning.domain.model.RoutePlan;

/** Publicado quando uma rota é criada, ainda dentro da transação. */
public record RoutePlanned(RoutePlan plan) {
}
