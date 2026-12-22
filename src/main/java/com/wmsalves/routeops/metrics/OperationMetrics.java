package com.wmsalves.routeops.metrics;

import com.wmsalves.routeops.deliveries.application.DeliveryFinished;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.planning.application.PlanningSettings;
import com.wmsalves.routeops.planning.application.RoutePlanRepository;
import com.wmsalves.routeops.planning.application.RoutePlanned;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;

/**
 * Traduz o que acontece na operação em números. As etiquetas são listas fechadas: um id ou endereço em uma etiqueta
 * criaria uma série por entrega e levaria dados de clientes para o servidor de métricas.
 */
@Component
class OperationMetrics {

    private final MeterRegistry registry;
    private final RoutePlanRepository routePlans;
    private final PlanningSettings settings;
    private final Timer delay;

    OperationMetrics(MeterRegistry registry, RoutePlanRepository routePlans, PlanningSettings settings) {
        this.registry = registry;
        this.routePlans = routePlans;
        this.settings = settings;
        this.delay = Timer.builder("routeops.deliveries.delay")
                .description("How late each delivery was, compared with its plan; zero when on time")
                .serviceLevelObjectives(Duration.ofMinutes(1), Duration.ofMinutes(15), Duration.ofMinutes(30),
                        Duration.ofHours(1), Duration.ofHours(2))
                .register(registry);
    }

    @EventListener
    void on(DeliveryFinished event) {
        Delivery delivery = event.delivery();
        registry.counter("routeops.deliveries.finished",
                "outcome", tag(delivery.getStatus()),
                "reason", delivery.getFailureReason() == null ? "none" : tag(delivery.getFailureReason())).increment();
        if (delivery.getProof() != null) {
            plannedArrival(delivery).ifPresent(planned -> {
                Duration late = Duration.between(planned, delivery.getProof().deliveredAt());
                delay.record(late.isNegative() ? Duration.ZERO : late);
            });
        }
    }

    @EventListener
    void on(RoutePlanned event) {
        registry.counter("routeops.routes.planned").increment();
        registry.counter("routeops.routes.planned.stops").increment(event.plan().getStops().size());
    }

    private Optional<Instant> plannedArrival(Delivery delivery) {
        return routePlans.findActiveByDeliveryId(delivery.getId()).flatMap(plan -> arrivalIn(plan, delivery));
    }

    private Optional<Instant> arrivalIn(RoutePlan plan, Delivery delivery) {
        return plan.getStops().stream()
                .filter(stop -> stop.deliveryId().equals(delivery.getId()) && stop.plannedArrival() != null)
                .map(PlannedStop::plannedArrival)
                .map(time -> plan.getPlannedDate().atTime(time).atZone(settings.timeZone()).toInstant())
                .findFirst();
    }

    private static String tag(Enum<?> value) {
        return value.name().toLowerCase(Locale.ROOT);
    }
}
