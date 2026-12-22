package com.wmsalves.routeops.identity.application;

import java.time.Instant;
import java.util.UUID;

/** Um login em um aparelho. O hash anterior serve para reconhecer um código que já foi trocado. */
public record UserSession(UUID id, UUID userId, String tokenHash, String previousTokenHash, Instant renewedAt,
                          Instant createdAt, Instant expiresAt) {
}
