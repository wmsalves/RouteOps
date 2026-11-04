package com.wmsalves.routeops.identity.domain.model;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

public class User {

    private final UUID id;
    private final String email;
    private final String passwordHash;
    private final Role role;
    private final Instant createdAt;

    private User(UUID id, String email, String passwordHash, Role role, Instant createdAt) {
        this.id = Objects.requireNonNull(id);
        this.email = Objects.requireNonNull(email);
        this.passwordHash = Objects.requireNonNull(passwordHash);
        this.role = Objects.requireNonNull(role);
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public static User create(String email, String passwordHash, Role role, Clock clock) {
        return new User(UUID.randomUUID(), normalizeEmail(email), passwordHash, role, clock.instant());
    }

    public static User reconstitute(UUID id, String email, String passwordHash, Role role, Instant createdAt) {
        return new User(id, email, passwordHash, role, createdAt);
    }

    /** Forma canônica usada para armazenar e buscar e-mails, que não diferenciam maiúsculas. */
    public static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getPasswordHash() { return passwordHash; }
    public Role getRole() { return role; }
    public Instant getCreatedAt() { return createdAt; }
}
