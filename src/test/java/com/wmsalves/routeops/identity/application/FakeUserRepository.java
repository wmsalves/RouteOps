package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.util.HashMap;
import java.util.List;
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
    public Page<User> findAll(Role role, Pageable pageable) {
        List<User> users = usersByEmail.values().stream()
                .filter(user -> role == null || user.getRole() == role)
                .toList();
        return new PageImpl<>(users, pageable, users.size());
    }

    @Override
    public boolean hasAnyUser() {
        return !usersByEmail.isEmpty();
    }
}
