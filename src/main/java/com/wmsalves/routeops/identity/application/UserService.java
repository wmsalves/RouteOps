package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException;
import com.wmsalves.routeops.identity.domain.exception.InvalidPasswordException;
import com.wmsalves.routeops.identity.domain.model.PasswordPolicy;
import com.wmsalves.routeops.identity.domain.model.User;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

@Service
public class UserService {

    private final UserRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    public UserService(UserRepository repository, PasswordEncoder passwordEncoder, Clock clock) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Transactional
    public User create(CreateUserCommand command) {
        if (!PasswordPolicy.isSatisfiedBy(command.password())) {
            throw new InvalidPasswordException();
        }
        String email = User.normalizeEmail(command.email());
        if (repository.existsByEmail(email)) {
            throw new EmailAlreadyInUseException(email);
        }
        return repository.save(User.create(email, passwordEncoder.encode(command.password()), command.role(), clock));
    }

    @Transactional(readOnly = true)
    public Optional<User> find(UUID id) {
        return repository.findById(id);
    }

    @Transactional(readOnly = true)
    public boolean hasAnyUser() {
        return repository.hasAnyUser();
    }
}
