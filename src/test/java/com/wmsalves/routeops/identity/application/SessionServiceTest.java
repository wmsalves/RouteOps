package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.SessionEndedException;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SessionServiceTest {

    private static final class MovableClock extends Clock {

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

    private final MovableClock clock = new MovableClock();
    private final FakeUserRepository users = new FakeUserRepository();
    private final FakeUserSessionRepository sessions = new FakeUserSessionRepository();
    private final SessionService service = FakeUserSessionRepository.service(sessions, users, clock);
    private User user;

    @BeforeEach
    void setUp() {
        user = users.save(User.create("ana@example.com", "hash", Role.OPERATOR, clock));
    }

    @Test
    void shouldReplaceTheTokenOnEveryRenewalAndStoreOnlyItsHash() {
        String first = service.open(user, null).renewalToken();
        clock.advance(Duration.ofMinutes(10));

        SessionTokens renewed = service.renew(first);

        assertThat(renewed.access().value()).isEqualTo("token-for-ana@example.com");
        assertThat(renewed.renewalToken()).isNotEqualTo(first);
        assertThat(sessions.sessions.values()).singleElement()
                .satisfies(session -> assertThat(renewed.renewalToken()).doesNotContain(session.tokenHash()));
        assertThat(service.renew(renewed.renewalToken()).renewalToken()).isNotNull();
    }

    @Test
    void shouldLetTwoTabsRenewTogetherWithoutASecondToken() {
        String first = service.open(user, null).renewalToken();
        String second = service.renew(first).renewalToken();
        clock.advance(SessionService.REUSE_TOLERANCE);

        assertThat(service.renew(first).renewalToken()).isNull();
        assertThat(service.renew(second).renewalToken()).isNotNull();
    }

    @Test
    void shouldEndTheSessionWhenAReplacedTokenComesBack() {
        String copied = service.open(user, null).renewalToken();
        String current = service.renew(copied).renewalToken();
        clock.advance(SessionService.REUSE_TOLERANCE.plusSeconds(1));

        assertEnded(copied);
        assertEnded(current);
    }

    @Test
    void shouldEndAfterAWeekWithoutUseAndAfterAMonthInAnyCase() {
        String idle = service.open(user, null).renewalToken();
        clock.advance(Duration.ofDays(7));
        assertEnded(idle);

        String token = service.open(user, null).renewalToken();
        for (int week = 0; week < 4; week++) {
            clock.advance(Duration.ofDays(6));
            token = service.renew(token).renewalToken();
        }
        clock.advance(Duration.ofDays(5));
        SessionTokens last = service.renew(token);
        assertThat(last.renewalExpiresIn()).isEqualTo(Duration.ofDays(1));
        clock.advance(Duration.ofDays(1));
        assertEnded(last.renewalToken());
    }

    @Test
    void shouldNotRenewForADeactivatedUserNorForGarbage() {
        String token = service.open(user, null).renewalToken();
        user.setActive(false);

        assertEnded(token);
        assertThat(sessions.sessions).isEmpty();
        assertEnded(null);
        assertEnded("garbage");
        assertEnded("not-a-uuid.secret");
    }

    @Test
    void shouldEndOnlyTheSessionThatTheTokenProves() {
        String token = service.open(user, null).renewalToken();
        String other = service.open(user, null).renewalToken();

        service.end(token.substring(0, token.indexOf('.')) + ".guess");
        assertThat(sessions.sessions).hasSize(2);
        service.end(token);

        assertEnded(token);
        assertThat(service.renew(other).renewalToken()).isNotNull();
    }

    @Test
    void shouldReplaceTheSessionOfTheSameBrowserAndDropExpiredOnes() {
        String first = service.open(user, null).renewalToken();
        service.open(user, first);
        assertThat(sessions.sessions).hasSize(1);

        clock.advance(Duration.ofDays(8));
        service.open(user, null);
        assertThat(sessions.sessions).hasSize(1);
    }

    private void assertEnded(String token) {
        assertThatThrownBy(() -> service.renew(token)).isInstanceOf(SessionEndedException.class);
    }
}
