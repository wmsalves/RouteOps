package com.wmsalves.routeops.shared.infrastructure.http;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class RequestPacerTest {

    private static final Duration SECOND = Duration.ofSeconds(1);

    private final AtomicLong now = new AtomicLong();
    private final List<Long> waits = new ArrayList<>();
    private final RequestPacer pacer = new RequestPacer(SECOND, now::get, waits::add);

    @Test
    void shouldSpaceCallsMadeAtTheSameTime() {
        for (int call = 0; call < 3; call++) {
            assertThat(pacer.awaitTurn(Duration.ofSeconds(5))).isTrue();
        }

        assertThat(waits).containsExactly(0L, SECOND.toNanos(), 2 * SECOND.toNanos());
    }

    @Test
    void shouldNotWaitAfterAnIdleInterval() {
        pacer.awaitTurn(SECOND);
        now.addAndGet(Duration.ofSeconds(10).toNanos());
        pacer.awaitTurn(SECOND);

        assertThat(waits).containsExactly(0L, 0L);
    }

    @Test
    void shouldGiveUpWithoutTakingATurnWhenTheWaitIsTooLong() {
        pacer.awaitTurn(Duration.ZERO);

        assertThat(pacer.awaitTurn(Duration.ofMillis(500))).isFalse();
        assertThat(pacer.awaitTurn(SECOND)).isTrue();
        assertThat(waits).containsExactly(0L, SECOND.toNanos());
    }
}
