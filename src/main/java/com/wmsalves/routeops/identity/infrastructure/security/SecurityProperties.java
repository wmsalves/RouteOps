package com.wmsalves.routeops.identity.infrastructure.security;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

@Validated
@ConfigurationProperties("routeops.security")
public record SecurityProperties(@Valid @NotNull Jwt jwt, @NotNull Admin admin) {

    /** O segredo não tem valor padrão: sem ele a aplicação não sobe, em vez de assinar com uma chave conhecida. */
    public record Jwt(
            @NotBlank @Size(min = 32, message = "must have at least 32 characters") String secret,
            @NotBlank String issuer,
            @NotNull Duration accessTokenTtl
    ) {
    }

    /** Administrador inicial, criado somente se ambos os valores forem informados e não houver usuários. */
    public record Admin(String email, String password) {
    }
}
