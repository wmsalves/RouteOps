package com.wmsalves.routeops.identity.domain.model;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

public class User {

    private final UUID id;
    private final String email;
    private String passwordHash;
    private final Role role;
    private boolean active;
    private final Instant createdAt;

    private User(UUID id, String email, String passwordHash, Role role, boolean active, Instant createdAt) {
        this.id = Objects.requireNonNull(id);
        this.email = Objects.requireNonNull(email);
        this.passwordHash = Objects.requireNonNull(passwordHash);
        this.role = Objects.requireNonNull(role);
        this.active = active;
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public static User create(String email, String passwordHash, Role role, Clock clock) {
        return new User(UUID.randomUUID(), normalizeEmail(email), passwordHash, role, true, clock.instant());
    }

    public static User reconstitute(UUID id, String email, String passwordHash, Role role, boolean active,
                                    Instant createdAt) {
        return new User(id, email, passwordHash, role, active, createdAt);
    }

    /** Forma canônica usada para armazenar e buscar e-mails, que não diferenciam maiúsculas. */
    public static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    public void changePasswordHash(String newPasswordHash) {
        passwordHash = Objects.requireNonNull(newPasswordHash);
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getPasswordHash() { return passwordHash; }
    public Role getRole() { return role; }
    public boolean isActive() { return active; }
    public Instant getCreatedAt() { return createdAt; }
}
