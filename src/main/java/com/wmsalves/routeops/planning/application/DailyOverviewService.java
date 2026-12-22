package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryFilter;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.fleet.application.DriverService;
import com.wmsalves.routeops.fleet.application.VehicleService;
import com.wmsalves.routeops.fleet.domain.model.Vehicle;
import com.wmsalves.routeops.planning.application.DailyOverview.RouteOverview;
import com.wmsalves.routeops.planning.application.DailyOverview.StopOverview;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import com.wmsalves.routeops.planning.domain.model.RoutePlanStatus;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class DailyOverviewService {

    /** Evita acusar atraso por uma diferença que a própria estimativa de horário já tem. */
    private static final Duration LATE_TOLERANCE = Duration.ofMinutes(15);

    private final RoutePlanRepository repository;
    private final DeliveryService deliveryService;
    private final DriverService driverService;
    private final VehicleService vehicleService;
    private final PlanningSettings settings;
    private final Clock clock;

    public DailyOverviewService(RoutePlanRepository repository, DeliveryService deliveryService,
                                DriverService driverService, VehicleService vehicleService,
                                PlanningSettings settings, Clock clock) {
        this.repository = repository;
        this.deliveryService = deliveryService;
        this.driverService = driverService;
        this.vehicleService = vehicleService;
        this.settings = settings;
        this.clock = clock;
    }

    /** Sem data, usa o dia de hoje no fuso da operação. */
    @Transactional(readOnly = true)
    public DailyOverview get(Optional<LocalDate> requestedDate) {
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), settings.timeZone()).truncatedTo(ChronoUnit.MINUTES);
        LocalDate date = requestedDate.orElse(now.toLocalDate());

        List<RoutePlan> plans = repository.findByPlannedDate(date).stream()
                .filter(plan -> plan.getStatus() != RoutePlanStatus.CANCELLED)
                .toList();
        Map<UUID, Delivery> deliveries = deliveryService
                .getAll(plans.stream().flatMap(plan -> plan.getDeliveryIds().stream()).distinct().toList()).stream()
                .collect(Collectors.toMap(Delivery::getId, Function.identity()));

        return new DailyOverview(date, date.equals(now.toLocalDate()) ? now.toLocalTime() : null,
                plans.stream().map(plan -> toRoute(plan, deliveries, now)).toList(),
                countWaiting(null), countWaiting(DeliveryPriority.HIGH));
    }

    private RouteOverview toRoute(RoutePlan plan, Map<UUID, Delivery> deliveries, LocalDateTime now) {
        Vehicle vehicle = vehicleService.get(plan.getVehicleId());
        return new RouteOverview(plan.getId(), plan.getDriverId(), driverService.get(plan.getDriverId()).getName(),
                vehicle.getId(), vehicle.getPlate(), vehicle.getModel(), plan.getStatus(), plan.getDistanceKm(),
                plan.getStops().stream()
                        .map(stop -> toStop(stop, deliveries.get(stop.deliveryId()), plan.getPlannedDate(), now))
                        .toList());
    }

    private static StopOverview toStop(PlannedStop stop, Delivery delivery, LocalDate date, LocalDateTime now) {
        boolean late = !delivery.getStatus().isFinished()
                && stop.plannedArrival() != null
                && now.isAfter(date.atTime(stop.plannedArrival()).plus(LATE_TOLERANCE));
        return new StopOverview(delivery.getId(), delivery.getDetails().description(),
                delivery.getDetails().address(), stop.plannedArrival(), delivery.getStatus(), late,
                delivery.getFailureReason(), delivery.getRescheduledAs() != null);
    }

    private long countWaiting(DeliveryPriority priority) {
        return deliveryService.list(new DeliveryFilter(DeliveryStatus.CREATED, priority), PageRequest.of(0, 1),
                DeliveryAccess.unrestricted()).getTotalElements();
    }
}
