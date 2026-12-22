package com.wmsalves.routeops.identity.infrastructure.security;

import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.FakeUserRepository;
import com.wmsalves.routeops.identity.application.FakeUserSessionRepository;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.exception.InvalidPasswordException;
import com.wmsalves.routeops.identity.domain.model.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InitialAdminBootstrapTest {

    private static final String PASSWORD = "correct-horse-battery";

    private FakeUserRepository repository;
    private UserService userService;

    @BeforeEach
    void setUp() {
        repository = new FakeUserRepository();
        userService = new UserService(repository,
                FakeUserSessionRepository.service(new FakeUserSessionRepository(), repository, Clock.systemUTC()), new BCryptPasswordEncoder(4), Clock.systemUTC());
    }

    @Test
    void shouldCreateAdminWhenThereAreNoUsers() {
        bootstrap("admin@example.com", PASSWORD).run(null);

        assertThat(repository.findByEmail("admin@example.com"))
                .hasValueSatisfying(user -> assertThat(user.getRole()).isEqualTo(Role.ADMIN));
    }

    @Test
    void shouldDoNothingWhenNotConfigured() {
        bootstrap("", "").run(null);

        assertThat(repository.hasAnyUser()).isFalse();
    }

    @Test
    void shouldNotCreateAdminWhenUsersAlreadyExist() {
        userService.create(new CreateUserCommand("first@example.com", PASSWORD, Role.ADMIN));

        bootstrap("admin@example.com", PASSWORD).run(null);

        assertThat(repository.existsByEmail("admin@example.com")).isFalse();
    }

    @Test
    void shouldFailWhenOnlyOneValueIsConfigured() {
        assertThatThrownBy(() -> bootstrap("admin@example.com", "").run(null))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> bootstrap("", PASSWORD).run(null))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void shouldFailOnWeakPasswordInsteadOfCreatingAWeakAdmin() {
        assertThatThrownBy(() -> bootstrap("admin@example.com", "short").run(null))
                .isInstanceOf(InvalidPasswordException.class);
    }

    private InitialAdminBootstrap bootstrap(String email, String password) {
        SecurityProperties properties = new SecurityProperties(
                new SecurityProperties.Jwt("x".repeat(32), "https://routeops.test", Duration.ofHours(1)),
                new SecurityProperties.Admin(email, password));
        return new InitialAdminBootstrap(userService, properties);
    }
}
