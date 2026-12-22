package com.wmsalves.routeops.identity.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public final class FakeUserSessionRepository implements UserSessionRepository {

    final Map<UUID, UserSession> sessions = new HashMap<>();

    public static SessionService service(FakeUserSessionRepository sessions, UserRepository users, Clock clock) {
        return new SessionService(sessions, users,
                (user, sessionId) -> new IssuedToken("token-for-" + user.getEmail(), Duration.ofMinutes(10)),
                new SessionSettings(Duration.ofDays(7), Duration.ofDays(30), true), clock);
    }

    @Override
    public void create(UserSession session) {
        sessions.put(session.id(), session);
    }

    @Override
    public Optional<UserSession> findById(UUID id) {
        return Optional.ofNullable(sessions.get(id));
    }

    @Override
    public boolean renew(UUID id, String expectedHash, String newHash, Instant renewedAt, Instant expiresAt) {
        UserSession session = sessions.get(id);
        if (session == null || !session.tokenHash().equals(expectedHash)) {
            return false;
        }
        sessions.put(id, new UserSession(id, session.userId(), newHash, expectedHash, renewedAt, session.createdAt(),
                expiresAt));
        return true;
    }

    @Override
    public void delete(UUID id) {
        sessions.remove(id);
    }

    @Override
    public void deleteByUser(UUID userId) {
        sessions.values().removeIf(session -> session.userId().equals(userId));
    }

    @Override
    public void deleteByUserExcept(UUID userId, UUID keptSessionId) {
        sessions.values().removeIf(session -> session.userId().equals(userId) && !session.id().equals(keptSessionId));
    }

    @Override
    public void deleteExpired(Instant now) {
        sessions.values().removeIf(session -> !session.expiresAt().isAfter(now));
    }
}
