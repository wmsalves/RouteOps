package com.wmsalves.routeops.geocoding.infrastructure.nominatim;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param url          endereço de um servidor Nominatim; vazio desliga a busca
 * @param countryCodes países aceitos nos resultados, em códigos ISO separados por vírgula
 */
@ConfigurationProperties("routeops.geocoding")
public record GeocodingSettings(String url, String countryCodes) {
}
