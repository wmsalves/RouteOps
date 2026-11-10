package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.InvalidCredentialsException;
import com.wmsalves.routeops.identity.domain.exception.TooManyLoginAttemptsException;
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
    private static final String ADDRESS = "10.0.0.1";

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private FakeUserRepository repository;
    private AuthenticationService service;

    @BeforeEach
    void setUp() {
        repository = new FakeUserRepository();
        repository.save(User.create("ana@example.com", encoder.encode(PASSWORD), Role.OPERATOR, Clock.systemUTC()));
        TokenIssuer issuer = user -> new IssuedToken("token-for-" + user.getEmail(), Duration.ofHours(1));
        service = new AuthenticationService(repository, encoder, issuer, new LoginAttemptLimiter(Clock.systemUTC()));
    }

    @Test
    void shouldIssueTokenForCorrectCredentialsRegardlessOfEmailCase() {
        assertThat(service.login("ANA@example.com", PASSWORD, ADDRESS).value()).isEqualTo("token-for-ana@example.com");
    }

    @Test
    void shouldRejectWrongPassword() {
        assertThatThrownBy(() -> service.login("ana@example.com", "wrong-password-value", ADDRESS))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void shouldRejectUnknownEmailWithTheSameError() {
        assertThatThrownBy(() -> service.login("nobody@example.com", PASSWORD, ADDRESS))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void shouldRejectPasswordLongerThanTheHashLimitInsteadOfFailing() {
        assertThatThrownBy(() -> service.login("ana@example.com", "a".repeat(200), ADDRESS))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void shouldRejectADeactivatedUserWithTheSameError() {
        repository.findByEmail("ana@example.com").orElseThrow().setActive(false);

        assertThatThrownBy(() -> service.login("ana@example.com", PASSWORD, ADDRESS))
                .isInstanceOf(InvalidCredentialsException.class);
    }

    @Test
    void shouldBlockAfterRepeatedFailuresEvenWithTheRightPassword() {
        for (int attempt = 0; attempt < LoginAttemptLimiter.MAX_FAILURES_PER_ACCOUNT; attempt++) {
            assertThatThrownBy(() -> service.login("ana@example.com", "wrong-password-value", ADDRESS))
                    .isInstanceOf(InvalidCredentialsException.class);
        }

        assertThatThrownBy(() -> service.login("ANA@example.com", PASSWORD, ADDRESS))
                .isInstanceOf(TooManyLoginAttemptsException.class);
        assertThat(service.login("ana@example.com", PASSWORD, "10.0.0.2").value()).isEqualTo("token-for-ana@example.com");
    }

    @Test
    void shouldForgetFailuresAfterASuccessfulLogin() {
        for (int attempt = 0; attempt < LoginAttemptLimiter.MAX_FAILURES_PER_ACCOUNT - 1; attempt++) {
            assertThatThrownBy(() -> service.login("ana@example.com", "wrong-password-value", ADDRESS))
                    .isInstanceOf(InvalidCredentialsException.class);
        }
        service.login("ana@example.com", PASSWORD, ADDRESS);

        assertThatThrownBy(() -> service.login("ana@example.com", "wrong-password-value", ADDRESS))
                .isInstanceOf(InvalidCredentialsException.class);
        assertThat(service.login("ana@example.com", PASSWORD, ADDRESS).value()).isEqualTo("token-for-ana@example.com");
    }
}
