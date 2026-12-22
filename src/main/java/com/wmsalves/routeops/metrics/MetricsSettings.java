package com.wmsalves.routeops.metrics;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.StringUtils;

/** @param token vazio mantém as métricas fechadas para todos */
@ConfigurationProperties("routeops.metrics")
record MetricsSettings(String token) {

    private static final int MIN_TOKEN_LENGTH = 32;

    MetricsSettings {
        if (StringUtils.hasText(token) && token.length() < MIN_TOKEN_LENGTH) {
            throw new IllegalArgumentException("METRICS_TOKEN must have at least 32 characters");
        }
    }

    boolean enabled() {
        return StringUtils.hasText(token);
    }

    @Override
    public String toString() {
        return "MetricsSettings[enabled=" + enabled() + "]";
    }
}
