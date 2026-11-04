package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.model.User;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public final class FakeUserRepository implements UserRepository {

    private final Map<String, User> usersByEmail = new HashMap<>();

    @Override
    public User save(User user) {
        usersByEmail.put(user.getEmail(), user);
        return user;
    }

    @Override
    public Optional<User> findById(UUID id) {
        return usersByEmail.values().stream().filter(user -> user.getId().equals(id)).findFirst();
    }

    @Override
    public Optional<User> findByEmail(String normalizedEmail) {
        return Optional.ofNullable(usersByEmail.get(normalizedEmail));
    }

    @Override
    public boolean existsByEmail(String normalizedEmail) {
        return usersByEmail.containsKey(normalizedEmail);
    }

    @Override
    public boolean hasAnyUser() {
        return !usersByEmail.isEmpty();
    }
}
