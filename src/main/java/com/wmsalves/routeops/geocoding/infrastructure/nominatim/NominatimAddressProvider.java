package com.wmsalves.routeops.geocoding.infrastructure.nominatim;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.wmsalves.routeops.geocoding.application.AddressProvider;
import com.wmsalves.routeops.geocoding.domain.AddressMatch;
import com.wmsalves.routeops.geocoding.domain.AddressSearchUnavailableException;
import com.wmsalves.routeops.shared.infrastructure.http.OutboundHttpSettings;
import com.wmsalves.routeops.shared.infrastructure.http.OutboundMeter;
import com.wmsalves.routeops.shared.infrastructure.http.RequestPacer;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;

@Component
class NominatimAddressProvider implements AddressProvider {

    private static final Logger log = LoggerFactory.getLogger(NominatimAddressProvider.class);
    private static final int MAX_RESULTS = 5;
    private static final int COORDINATE_SCALE = 6;
    private static final Duration MAXIMUM_WAIT = Duration.ofSeconds(3);

    private final GeocodingSettings settings;
    private final RestClient client;
    private final RequestPacer pacer;
    private final OutboundMeter meter;

    NominatimAddressProvider(GeocodingSettings settings, OutboundHttpSettings http, MeterRegistry registry) {
        this.settings = settings;
        this.client = StringUtils.hasText(settings.url()) ? http.clientFor(settings.url()) : null;
        this.pacer = http.newPacer();
        this.meter = new OutboundMeter(registry, "geocoding");
    }

    @Override
    public List<AddressMatch> search(String query) {
        if (client == null) {
            throw new AddressSearchUnavailableException("Address search is not configured");
        }
        if (!pacer.awaitTurn(MAXIMUM_WAIT)) {
            meter.skipped("busy");
            throw new AddressSearchUnavailableException("Address search is busy; try again in a few seconds");
        }
        try {
            Place[] places = meter.time(() -> client.get()
                    .uri(builder -> builder.path("/search")
                            .queryParam("q", "{query}")
                            .queryParam("format", "jsonv2")
                            .queryParam("limit", MAX_RESULTS)
                            .queryParam("countrycodes", "{countries}")
                            .build(query, settings.countryCodes()))
                    .header(HttpHeaders.ACCEPT_LANGUAGE, "pt-BR")
                    .retrieve()
                    .body(Place[].class));
            return places == null ? List.of() : Arrays.stream(places).map(Place::toMatch).toList();
        } catch (RestClientException exception) {
            // Só o tipo do erro: a mensagem traz a URL e, com ela, o endereço pesquisado.
            log.warn("Address search failed: {}", exception.getClass().getSimpleName());
            throw new AddressSearchUnavailableException("Address search did not respond", exception);
        }
    }

    private record Place(@JsonProperty("display_name") String displayName, BigDecimal lat, BigDecimal lon) {

        AddressMatch toMatch() {
            return new AddressMatch(displayName, round(lat), round(lon));
        }

        private static BigDecimal round(BigDecimal coordinate) {
            return coordinate.setScale(COORDINATE_SCALE, RoundingMode.HALF_UP);
        }
    }
}
