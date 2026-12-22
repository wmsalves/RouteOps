package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.CannotDeactivateSelfException;
import com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException;
import com.wmsalves.routeops.identity.domain.exception.InvalidPasswordException;
import com.wmsalves.routeops.identity.domain.exception.UserNotFoundException;
import com.wmsalves.routeops.identity.domain.exception.WrongCurrentPasswordException;
import com.wmsalves.routeops.identity.domain.model.PasswordPolicy;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

@Service
public class UserService {

    private final UserRepository repository;
    private final SessionService sessions;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    public UserService(UserRepository repository, SessionService sessions, PasswordEncoder passwordEncoder,
                       Clock clock) {
        this.repository = repository;
        this.sessions = sessions;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Transactional
    public User create(CreateUserCommand command) {
        requireValidPassword(command.password());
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
    public Optional<User> findByEmail(String email) {
        return repository.findByEmail(User.normalizeEmail(email));
    }

    @Transactional(readOnly = true)
    public Page<User> list(Role role, Pageable pageable) {
        return repository.findAll(role, pageable);
    }

    /** Impedir a autodesativação garante que sempre reste ao menos o administrador que fez a alteração. */
    @Transactional
    public User setActive(UUID id, boolean active, UUID actorId) {
        if (!active && id.equals(actorId)) {
            throw new CannotDeactivateSelfException();
        }
        User user = get(id);
        user.setActive(active);
        if (!active) {
            sessions.endOthers(id, null);
        }
        return repository.save(user);
    }

    @Transactional
    public User resetPassword(UUID id, String newPassword) {
        requireValidPassword(newPassword);
        User user = get(id);
        sessions.endOthers(id, null);
        user.changePasswordHash(passwordEncoder.encode(newPassword));
        return repository.save(user);
    }

    /** Mantém só a sessão em que a senha foi trocada: quem troca pode estar expulsando alguém. */
    @Transactional
    public User changeOwnPassword(UUID id, String currentPassword, String newPassword, UUID currentSessionId) {
        User user = get(id);
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new WrongCurrentPasswordException();
        }
        requireValidPassword(newPassword);
        sessions.endOthers(id, currentSessionId);
        user.changePasswordHash(passwordEncoder.encode(newPassword));
        return repository.save(user);
    }

    private User get(UUID id) {
        return repository.findById(id).orElseThrow(() -> new UserNotFoundException(id));
    }

    private static void requireValidPassword(String password) {
        if (!PasswordPolicy.isSatisfiedBy(password)) {
            throw new InvalidPasswordException();
        }
    }

    @Transactional(readOnly = true)
    public boolean hasAnyUser() {
        return repository.hasAnyUser();
    }
}
