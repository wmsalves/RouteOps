package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.CannotDeactivateSelfException;
import com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException;
import com.wmsalves.routeops.identity.domain.exception.InvalidPasswordException;
import com.wmsalves.routeops.identity.domain.exception.WrongCurrentPasswordException;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class UserServiceTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-01-10T10:00:00Z"), ZoneOffset.UTC);
    private static final String PASSWORD = "correct-horse-battery";

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private FakeUserRepository repository;
    private SessionService sessions;
    private UserService service;

    @BeforeEach
    void setUp() {
        repository = new FakeUserRepository();
        sessions = FakeUserSessionRepository.service(new FakeUserSessionRepository(), repository, CLOCK);
        service = new UserService(repository, sessions, encoder, CLOCK);
    }

    @Test
    void shouldNormalizeEmailAndStoreOnlyAHash() {
        User user = service.create(new CreateUserCommand("  Ana@Example.COM ", PASSWORD, Role.OPERATOR));

        assertThat(user.getEmail()).isEqualTo("ana@example.com");
        assertThat(user.getPasswordHash()).isNotEqualTo(PASSWORD);
        assertThat(encoder.matches(PASSWORD, user.getPasswordHash())).isTrue();
        assertThat(user.getCreatedAt()).isEqualTo(CLOCK.instant());
    }

    @Test
    void shouldRejectEmailThatDiffersOnlyByCase() {
        service.create(new CreateUserCommand("ana@example.com", PASSWORD, Role.OPERATOR));

        assertThatThrownBy(() -> service.create(new CreateUserCommand("ANA@example.com", PASSWORD, Role.DRIVER)))
                .isInstanceOf(EmailAlreadyInUseException.class);
    }

    @Test
    void shouldRejectShortPassword() {
        assertThatThrownBy(() -> service.create(new CreateUserCommand("ana@example.com", "elevenchars", Role.DRIVER)))
                .isInstanceOf(InvalidPasswordException.class);
        assertThat(repository.hasAnyUser()).isFalse();
    }

    @Test
    void shouldAcceptPasswordAtTheByteLimit() {
        service.create(new CreateUserCommand("ana@example.com", "a".repeat(72), Role.DRIVER));

        assertThat(repository.hasAnyUser()).isTrue();
    }

    @Test
    void shouldRejectPasswordOverTheByteLimitEvenWithFewCharacters() {
        String multiByte = "é".repeat(37);

        assertThatThrownBy(() -> service.create(new CreateUserCommand("ana@example.com", multiByte, Role.DRIVER)))
                .isInstanceOf(InvalidPasswordException.class);
    }

    @Test
    void shouldNotLetAUserDeactivateThemselves() {
        User user = service.create(new CreateUserCommand("ana@example.com", PASSWORD, Role.ADMIN));

        assertThatThrownBy(() -> service.setActive(user.getId(), false, user.getId()))
                .isInstanceOf(CannotDeactivateSelfException.class);
        assertThat(user.isActive()).isTrue();
    }

    @Test
    void shouldRequireTheCurrentPasswordAndAValidNewOne() {
        User user = service.create(new CreateUserCommand("ana@example.com", PASSWORD, Role.DRIVER));
        String newPassword = "a-brand-new-password";

        assertThatThrownBy(() -> service.changeOwnPassword(user.getId(), "wrong-password-value", newPassword, null))
                .isInstanceOf(WrongCurrentPasswordException.class);
        assertThatThrownBy(() -> service.changeOwnPassword(user.getId(), PASSWORD, "short", null))
                .isInstanceOf(InvalidPasswordException.class);
        assertThat(encoder.matches(PASSWORD, user.getPasswordHash())).isTrue();

        service.changeOwnPassword(user.getId(), PASSWORD, newPassword, null);

        assertThat(encoder.matches(newPassword, user.getPasswordHash())).isTrue();
    }
}
