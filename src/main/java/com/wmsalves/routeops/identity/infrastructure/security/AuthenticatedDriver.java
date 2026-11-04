package com.wmsalves.routeops.identity.infrastructure.security;

import org.springframework.security.core.Authentication;

import java.util.Optional;
import java.util.UUID;

public final class AuthenticatedDriver {

    private static final String DRIVER_AUTHORITY = "ROLE_DRIVER";

    private AuthenticatedDriver() {
    }

    /** Retorna o id do usuário se ele for motorista; os demais perfis não têm restrição por atribuição. */
    public static Optional<UUID> userIdOf(Authentication authentication) {
        boolean driver = authentication.getAuthorities().stream()
                .anyMatch(authority -> DRIVER_AUTHORITY.equals(authority.getAuthority()));
        return driver ? Optional.of(UUID.fromString(authentication.getName())) : Optional.empty();
    }
}
