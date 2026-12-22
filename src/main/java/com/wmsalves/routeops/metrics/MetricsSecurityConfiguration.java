package com.wmsalves.routeops.metrics;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * As métricas têm um token próprio e fixo: quem as coleta é um programa, que não faz login nem renova o acesso, e o
 * token dele não abre mais nada. O acesso de um usuário, mesmo administrador, não vale aqui.
 */
@Configuration
class MetricsSecurityConfiguration {

    @Bean
    @Order(1)
    SecurityFilterChain metricsSecurity(HttpSecurity http, MetricsSettings settings,
                                        AuthenticationEntryPoint entryPoint) throws Exception {
        return http
                .securityMatcher("/actuator/prometheus")
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(requests -> requests.anyRequest().access(
                        (authentication, context) -> new AuthorizationDecision(isAllowed(context.getRequest(), settings))))
                .exceptionHandling(exceptions -> exceptions.authenticationEntryPoint(entryPoint))
                .build();
    }

    private static boolean isAllowed(HttpServletRequest request, MetricsSettings settings) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        // O tempo de comparação não pode revelar quantos caracteres do token estão certos.
        return settings.enabled() && header != null
                && MessageDigest.isEqual(bytes(header), bytes("Bearer " + settings.token()));
    }

    private static byte[] bytes(String value) {
        return value.getBytes(StandardCharsets.UTF_8);
    }
}
