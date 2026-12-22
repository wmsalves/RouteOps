package com.wmsalves.routeops.geocoding.domain;

import java.math.BigDecimal;

/** Lugar encontrado para um texto de busca. */
public record AddressMatch(String label, BigDecimal latitude, BigDecimal longitude) {
}
