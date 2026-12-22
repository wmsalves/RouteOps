package com.wmsalves.routeops.shared.infrastructure.http;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;

/**
 * Regras comuns às chamadas para serviços externos.
 *
 * @param userAgent       identifica a aplicação, como exigem os serviços públicos do OpenStreetMap
 * @param timeout         limite para conectar e, separadamente, para receber a resposta
 * @param minimumInterval intervalo mínimo entre duas chamadas ao mesmo serviço
 */
@ConfigurationProperties("routeops.outbound")
public record OutboundHttpSettings(String userAgent, Duration timeout, Duration minimumInterval) {

    public RestClient clientFor(String baseUrl) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(timeout).build());
        requestFactory.setReadTimeout(timeout);
        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .defaultHeader(HttpHeaders.USER_AGENT, userAgent)
                .build();
    }

    public RequestPacer newPacer() {
        return new RequestPacer(minimumInterval);
    }
}
