package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.InvalidCredentialsException;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AuthenticationServiceTest {

    private static final String PASSWORD = "correct-horse-battery";

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private AuthenticationService service;

    @BeforeEach
    void setUp() {
        FakeUserRepository repository = new FakeUserRepository();
        repository.save(User.create("ana@example.com", encoder.encode(PASSWORD), Role.OPERATOR, Clock.systemUTC()));
        TokenIssuer issuer = user -> new IssuedToken("token-for-" + user.getEmail(), Duration.ofHours(1));
        service = new AuthenticationService(repository, encoder, issuer);
    }

    @Test
    void shouldIssueTokenForCorrectCredentialsRegardlessOfEmailCase() {
        assertThat(service.login("ANA@example.com", PASSWORD).value()).isEqualTo("token-for-ana@example.com");
    }

    @Test
    void shouldRejectWrongPassword() {
        assertThatThrownBy(() -> service.login("ana@example.com", "wrong-password-value"))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void shouldRejectUnknownEmailWithTheSameError() {
        assertThatThrownBy(() -> service.login("nobody@example.com", PASSWORD))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void shouldRejectPasswordLongerThanTheHashLimitInsteadOfFailing() {
        assertThatThrownBy(() -> service.login("ana@example.com", "a".repeat(200)))
                .isInstanceOf(InvalidCredentialsException.class);
    }
}
