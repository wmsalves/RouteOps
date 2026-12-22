package com.wmsalves.routeops.identity.application;

import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

/**
 * @param idleTimeout tempo sem renovar até a sessão terminar
 * @param lifetime duração máxima, mesmo com uso contínuo
 * @param secureCookie só desligue em desenvolvimento: sem isso o cookie pode trafegar sem HTTPS
 */
@Validated
@ConfigurationProperties("routeops.security.session")
public record SessionSettings(@NotNull Duration idleTimeout, @NotNull Duration lifetime, boolean secureCookie) {
}
