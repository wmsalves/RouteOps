package com.wmsalves.routeops.shared.infrastructure.http;

import java.time.Duration;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;

/** Espaça as chamadas a um serviço externo. O limite vale por instância da aplicação. */
public class RequestPacer {

    private final long intervalNanos;
    private final LongSupplier nanoClock;
    private final Sleeper sleeper;
    private long nextSlot;

    public RequestPacer(Duration interval) {
        this(interval, System::nanoTime, TimeUnit.NANOSECONDS::sleep);
    }

    RequestPacer(Duration interval, LongSupplier nanoClock, Sleeper sleeper) {
        this.intervalNanos = interval.toNanos();
        this.nanoClock = nanoClock;
        this.sleeper = sleeper;
        this.nextSlot = nanoClock.getAsLong();
    }

    /**
     * Espera a vez de chamar o serviço.
     *
     * @return falso, sem esperar, se a vez só chegaria depois de {@code maximumWait}
     */
    public boolean awaitTurn(Duration maximumWait) {
        long wait = reserve(maximumWait.toNanos());
        if (wait < 0) {
            return false;
        }
        try {
            sleeper.sleep(wait);
            return true;
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /** Só a reserva é sincronizada: esperar com a trava impediria os demais de desistir na hora. */
    private synchronized long reserve(long maximumWait) {
        long now = nanoClock.getAsLong();
        long wait = Math.max(0, nextSlot - now);
        if (wait > maximumWait) {
            return -1;
        }
        nextSlot = now + wait + intervalNanos;
        return wait;
    }

    @FunctionalInterface
    interface Sleeper {
        void sleep(long nanos) throws InterruptedException;
    }
}
