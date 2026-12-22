package com.wmsalves.routeops.shared.infrastructure.http;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;

import java.util.function.Supplier;

/** Mede as chamadas a um serviço externo e conta as que nem saíram, quando a aplicação segue sem ele. */
public class OutboundMeter {

    private final MeterRegistry registry;
    private final String service;

    public OutboundMeter(MeterRegistry registry, String service) {
        this.registry = registry;
        this.service = service;
    }

    public <T> T time(Supplier<T> call) {
        Timer.Sample sample = Timer.start(registry);
        String outcome = "error";
        try {
            T result = call.get();
            outcome = "success";
            return result;
        } finally {
            sample.stop(registry.timer("routeops.outbound.calls", "service", service, "outcome", outcome));
        }
    }

    /** @param reason {@code busy} quando a fila passou do limite; {@code paused} logo depois de uma falha */
    public void skipped(String reason) {
        registry.counter("routeops.outbound.skipped", "service", service, "reason", reason).increment();
    }
}
