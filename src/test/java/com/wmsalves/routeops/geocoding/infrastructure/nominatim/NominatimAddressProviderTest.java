package com.wmsalves.routeops.geocoding.infrastructure.nominatim;

import com.sun.net.httpserver.HttpServer;
import com.wmsalves.routeops.geocoding.domain.AddressMatch;
import com.wmsalves.routeops.geocoding.domain.AddressSearchUnavailableException;
import com.wmsalves.routeops.shared.infrastructure.http.OutboundHttpSettings;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NominatimAddressProviderTest {

    @Test
    void shouldIdentifyTheApplicationAndReadTheMatches() throws Exception {
        List<String> requests = new ArrayList<>();
        HttpServer server = server(200, """
                [{"place_id": 1, "display_name": "Praça Sete, Belo Horizonte", "lat": "-19.91912345", "lon": "-43.9386"}]
                """, requests);
        try {
            List<AddressMatch> matches = provider(server).search("Praça Sete & arredores");

            assertThat(matches).containsExactly(new AddressMatch("Praça Sete, Belo Horizonte",
                    new BigDecimal("-19.919123"), new BigDecimal("-43.938600")));
            assertThat(requests).containsExactly(
                    "RouteOps/test /search?q=Praça Sete & arredores&format=jsonv2&limit=5&countrycodes=br");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void shouldReportAnErrorOfTheServer() throws Exception {
        HttpServer server = server(500, "oops", new ArrayList<>());
        try {
            assertThatThrownBy(() -> provider(server).search("Savassi"))
                    .isInstanceOf(AddressSearchUnavailableException.class)
                    .hasMessage("Address search did not respond");
        } finally {
            server.stop(0);
        }
    }

    private static NominatimAddressProvider provider(HttpServer server) {
        return new NominatimAddressProvider(
                new GeocodingSettings("http://localhost:" + server.getAddress().getPort(), "br"),
                new OutboundHttpSettings("RouteOps/test", Duration.ofSeconds(2), Duration.ZERO), new SimpleMeterRegistry());
    }

    private static HttpServer server(int status, String body, List<String> requests) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            requests.add(exchange.getRequestHeaders().getFirst("User-Agent") + " " + exchange.getRequestURI().getPath()
                    + "?" + exchange.getRequestURI().getQuery());
            byte[] response = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
            exchange.sendResponseHeaders(status, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
        return server;
    }
}
