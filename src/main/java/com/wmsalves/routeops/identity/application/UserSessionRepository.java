package com.wmsalves.routeops.identity.application;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface UserSessionRepository {

    void create(UserSession session);

    Optional<UserSession> findById(UUID id);

    /** Troca o hash só se ele ainda for o esperado, para duas renovações ao mesmo tempo não valerem as duas. */
    boolean renew(UUID id, String expectedHash, String newHash, Instant renewedAt, Instant expiresAt);

    void delete(UUID id);

    void deleteByUser(UUID userId);

    void deleteByUserExcept(UUID userId, UUID keptSessionId);

    void deleteExpired(Instant now);
}
