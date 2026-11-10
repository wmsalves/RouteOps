package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;
import java.util.UUID;

public interface UserRepository {

    /** @throws com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException se o e-mail já existir */
    User save(User user);

    Optional<User> findById(UUID id);

    Optional<User> findByEmail(String normalizedEmail);

    boolean existsByEmail(String normalizedEmail);

    /** @param role perfil usado como filtro; nulo lista todos */
    Page<User> findAll(Role role, Pageable pageable);

    boolean hasAnyUser();
}
