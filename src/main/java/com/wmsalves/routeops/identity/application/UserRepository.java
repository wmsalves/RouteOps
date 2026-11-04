package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.model.User;

import java.util.Optional;
import java.util.UUID;

public interface UserRepository {

    /** @throws com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException se o e-mail já existir */
    User save(User user);

    Optional<User> findById(UUID id);

    Optional<User> findByEmail(String normalizedEmail);

    boolean existsByEmail(String normalizedEmail);

    boolean hasAnyUser();
}
