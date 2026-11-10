package com.wmsalves.routeops.identity.application;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Limita falhas de login em janelas fixas. O limite principal combina e-mail e endereço, para que um
 * atacante não consiga bloquear a conta de outra pessoa a partir de outro endereço; o limite por endereço
 * barra quem testa muitos e-mails diferentes.
 *
 * <p>Os contadores ficam na memória: reiniciar a aplicação os zera, e cada instância conta separadamente.
 */
@Component
public class LoginAttemptLimiter {

    static final int MAX_FAILURES_PER_ACCOUNT = 5;
    static final int MAX_FAILURES_PER_ADDRESS = 50;
    static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int PURGE_THRESHOLD = 10_000;

    private record Attempts(int failures, Instant windowEnd) {
    }

    private final Map<String, Attempts> attempts = new HashMap<>();
    private final Clock clock;

    public LoginAttemptLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Retorna quanto falta para liberar novas tentativas, ou vazio se ainda não houver bloqueio. */
    public synchronized Optional<Duration> blockedFor(String email, String address) {
        Instant now = clock.instant();
        return remaining(accountKey(email, address), MAX_FAILURES_PER_ACCOUNT, now)
                .or(() -> remaining(addressKey(address), MAX_FAILURES_PER_ADDRESS, now));
    }

    public synchronized void recordFailure(String email, String address) {
        Instant now = clock.instant();
        if (attempts.size() >= PURGE_THRESHOLD) {
            attempts.values().removeIf(entry -> !entry.windowEnd().isAfter(now));
        }
        increment(accountKey(email, address), now);
        increment(addressKey(address), now);
    }

    /** Um login certo zera só a conta: o contador do endereço continua, para não ser burlado com uma conta própria. */
    public synchronized void recordSuccess(String email, String address) {
        attempts.remove(accountKey(email, address));
    }

    private Optional<Duration> remaining(String key, int limit, Instant now) {
        Attempts entry = attempts.get(key);
        if (entry == null || !entry.windowEnd().isAfter(now) || entry.failures() < limit) {
            return Optional.empty();
        }
        return Optional.of(Duration.between(now, entry.windowEnd()));
    }

    private void increment(String key, Instant now) {
        attempts.merge(key, new Attempts(1, now.plus(WINDOW)), (current, first) ->
                current.windowEnd().isAfter(now) ? new Attempts(current.failures() + 1, current.windowEnd()) : first);
    }

    private static String accountKey(String email, String address) {
        return "account:" + address + ":" + email;
    }

    private static String addressKey(String address) {
        return "address:" + address;
    }
}
