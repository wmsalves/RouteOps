package com.wmsalves.routeops.planning.application;

import java.util.List;
import java.util.UUID;

/** Ordem sugerida e distâncias estimadas, em quilômetros, da ordem recebida e da sugerida. */
public record RouteSuggestion(List<UUID> deliveryIds, double originalDistanceKm, double suggestedDistanceKm) {
}
