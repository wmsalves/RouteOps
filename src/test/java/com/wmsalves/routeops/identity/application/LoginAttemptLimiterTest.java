package com.wmsalves.routeops.identity.application;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class LoginAttemptLimiterTest {

    private static final String EMAIL = "ana@example.com";
    private static final String ADDRESS = "10.0.0.1";

    private final MutableClock clock = new MutableClock();
    private final LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

    @Test
    void shouldBlockOnlyAfterReachingTheAccountLimit() {
        failures(EMAIL, ADDRESS, LoginAttemptLimiter.MAX_FAILURES_PER_ACCOUNT - 1);
        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).isEmpty();

        failures(EMAIL, ADDRESS, 1);

        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).contains(LoginAttemptLimiter.WINDOW);
    }

    @Test
    void shouldNotLetAnAttackerLockAnAccountFromAnotherAddress() {
        failures(EMAIL, "10.0.0.66", LoginAttemptLimiter.MAX_FAILURES_PER_ACCOUNT);

        assertThat(limiter.blockedFor(EMAIL, "10.0.0.66")).isPresent();
        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).isEmpty();
    }

    @Test
    void shouldBlockAnAddressTryingManyEmails() {
        for (int index = 0; index < LoginAttemptLimiter.MAX_FAILURES_PER_ADDRESS; index++) {
            limiter.recordFailure("user" + index + "@example.com", ADDRESS);
        }

        assertThat(limiter.blockedFor("another@example.com", ADDRESS)).isPresent();
        assertThat(limiter.blockedFor("another@example.com", "10.0.0.2")).isEmpty();
    }

    @Test
    void shouldReleaseAfterTheWindowAndStartCountingAgain() {
        failures(EMAIL, ADDRESS, LoginAttemptLimiter.MAX_FAILURES_PER_ACCOUNT);

        clock.advance(LoginAttemptLimiter.WINDOW.minusSeconds(1));
        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).contains(Duration.ofSeconds(1));

        clock.advance(Duration.ofSeconds(1));
        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).isEmpty();

        failures(EMAIL, ADDRESS, 1);
        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).isEmpty();
    }

    @Test
    void shouldResetTheAccountButNotTheAddressOnSuccess() {
        failures(EMAIL, ADDRESS, LoginAttemptLimiter.MAX_FAILURES_PER_ACCOUNT - 1);
        limiter.recordSuccess(EMAIL, ADDRESS);
        failures(EMAIL, ADDRESS, LoginAttemptLimiter.MAX_FAILURES_PER_ACCOUNT - 1);
        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).isEmpty();

        for (int round = 0; round < 12; round++) {
            failures(EMAIL, ADDRESS, 4);
            limiter.recordSuccess(EMAIL, ADDRESS);
        }

        assertThat(limiter.blockedFor(EMAIL, ADDRESS)).isPresent();
    }

    private void failures(String email, String address, int count) {
        for (int index = 0; index < count; index++) {
            limiter.recordFailure(email, address);
        }
    }

    private static final class MutableClock extends Clock {

        private Instant now = Instant.parse("2026-01-10T10:00:00Z");

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }
}
