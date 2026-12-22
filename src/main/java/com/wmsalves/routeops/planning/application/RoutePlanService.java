package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.fleet.application.DriverService;
import com.wmsalves.routeops.fleet.application.VehicleService;
import com.wmsalves.routeops.fleet.domain.model.Driver;
import com.wmsalves.routeops.fleet.domain.model.Vehicle;
import com.wmsalves.routeops.planning.domain.exception.InvalidRoutePlanException;
import com.wmsalves.routeops.planning.domain.exception.RoutePlanConflictException;
import com.wmsalves.routeops.planning.domain.exception.RoutePlanNotFoundException;
import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RouteOptimizer;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import com.wmsalves.routeops.planning.domain.model.RouteSchedule;
import com.wmsalves.routeops.planning.domain.model.RouteStop;
import com.wmsalves.routeops.planning.domain.model.RoutingProfile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class RoutePlanService {

    private final RoutePlanRepository repository;
    private final DriverService driverService;
    private final VehicleService vehicleService;
    private final DeliveryService deliveryService;
    private final RoutingProfile profile;
    private final Clock clock;

    public RoutePlanService(RoutePlanRepository repository, DriverService driverService,
                            VehicleService vehicleService, DeliveryService deliveryService,
                            PlanningSettings settings, Clock clock) {
        this.repository = repository;
        this.driverService = driverService;
        this.vehicleService = vehicleService;
        this.deliveryService = deliveryService;
        this.profile = settings.routingProfile();
        this.clock = clock;
    }

    /** Apenas calcula a sugestão: nada é salvo, e o operador decide se usa a ordem ao criar o plano. */
    @Transactional(readOnly = true)
    public RouteSuggestion suggestOrder(List<UUID> deliveryIds) {
        List<RouteStop> stops = stopsOf(deliveryIds);
        List<RouteStop> suggested = RouteOptimizer.optimize(stops, profile);
        return new RouteSuggestion(suggested.stream().map(RouteStop::deliveryId).toList(),
                RouteSchedule.of(stops, profile).distanceKm(), RouteSchedule.of(suggested, profile).distanceKm());
    }

    /** Prevê horários, distância e carga da ordem recebida, sem salvar nada. */
    @Transactional(readOnly = true)
    public RouteEstimate estimate(List<UUID> deliveryIds) {
        List<RouteStop> stops = stopsOf(deliveryIds);
        return RouteEstimate.of(stops, RouteSchedule.of(stops, profile), profile.departure());
    }

    private List<RouteStop> stopsOf(List<UUID> deliveryIds) {
        if (new HashSet<>(deliveryIds).size() != deliveryIds.size()) {
            throw new InvalidRoutePlanException("A delivery can appear only once in a route");
        }
        return deliveryService.getAll(deliveryIds).stream().map(RoutePlanService::toStop).toList();
    }

    private static RouteStop toStop(Delivery delivery) {
        DeliveryDetails details = delivery.getDetails();
        return new RouteStop(delivery.getId(),
                new GeoPoint(details.latitude().doubleValue(), details.longitude().doubleValue()),
                details.priority(), details.weightKg(), details.windowStart(), details.windowEnd());
    }

    /**
     * Roda em uma única transação: se uma entrega não puder ser planejada, nenhuma muda de status. O motorista e o
     * veículo ficam bloqueados, sempre nessa ordem, para duas criações simultâneas não reservarem a mesma agenda.
     */
    @Transactional
    public RoutePlan create(CreateRoutePlanCommand command) {
        driverService.getForPlanning(command.driverId());
        Vehicle vehicle = vehicleService.getForPlanning(command.vehicleId());
        ensureAvailable(command);

        List<RouteStop> stops = stopsOf(command.deliveryIds());
        RouteSchedule schedule = RouteSchedule.of(stops, profile);
        ensureFits(stops, schedule, vehicle);

        RoutePlan plan = RoutePlan.create(command.driverId(), command.vehicleId(), command.plannedDate(),
                schedule.arrivals().stream()
                        .map(arrival -> new PlannedStop(arrival.stop().deliveryId(), arrival.time())).toList(),
                schedule.distanceKm(), clock);
        plan.getDeliveryIds().forEach(deliveryService::plan);
        return repository.save(plan);
    }

    private void ensureAvailable(CreateRoutePlanCommand command) {
        List<RoutePlan> openPlans = repository.findByPlannedDate(command.plannedDate()).stream()
                .filter(plan -> plan.getStatus().isOpen())
                .toList();
        if (openPlans.stream().anyMatch(plan -> plan.getDriverId().equals(command.driverId()))) {
            throw new RoutePlanConflictException("The driver already has an open route plan on this date");
        }
        if (openPlans.stream().anyMatch(plan -> plan.getVehicleId().equals(command.vehicleId()))) {
            throw new RoutePlanConflictException("The vehicle already has an open route plan on this date");
        }
    }

    private static void ensureFits(List<RouteStop> stops, RouteSchedule schedule, Vehicle vehicle) {
        int loadKg = stops.stream().mapToInt(RouteStop::weightKg).sum();
        if (loadKg > vehicle.getCapacityKg()) {
            throw new RoutePlanConflictException("The load of %d kg exceeds the vehicle capacity of %d kg"
                    .formatted(loadKg, vehicle.getCapacityKg()));
        }
        if (schedule.hasLateArrival()) {
            throw new RoutePlanConflictException("At least one delivery would arrive after its window ends");
        }
    }

    /** Coloca em trânsito as entregas ainda planejadas; as que o motorista já avançou ficam como estão. */
    @Transactional
    public RoutePlan start(UUID id, Optional<UUID> driverUserId) {
        RoutePlan plan = get(id, driverUserId);
        plan.start(clock);
        plan.getDeliveryIds().stream()
                .filter(deliveryId -> statusOf(deliveryId) == DeliveryStatus.PLANNED)
                .forEach(deliveryId -> deliveryService.changeStatus(deliveryId, DeliveryStatus.IN_TRANSIT,
                        DeliveryAccess.unrestricted()));
        return repository.save(plan);
    }

    @Transactional
    public RoutePlan complete(UUID id, Optional<UUID> driverUserId) {
        RoutePlan plan = get(id, driverUserId);
        boolean allFinished = plan.getDeliveryIds().stream()
                .map(this::statusOf)
                .allMatch(DeliveryStatus::isFinished);
        if (!allFinished) {
            throw new RoutePlanConflictException("Every delivery must be delivered, failed or cancelled to complete the plan");
        }
        plan.complete(clock);
        return repository.save(plan);
    }

    /** Devolve as entregas a CREATED para poderem entrar em outro plano; canceladas continuam canceladas. */
    @Transactional
    public RoutePlan cancel(UUID id) {
        RoutePlan plan = get(id, Optional.empty());
        plan.cancel(clock);
        boolean anyStarted = plan.getDeliveryIds().stream()
                .map(this::statusOf)
                .anyMatch(status -> status != DeliveryStatus.PLANNED && status != DeliveryStatus.CANCELLED);
        if (anyStarted) {
            throw new RoutePlanConflictException("A plan with deliveries already in transit cannot be cancelled");
        }
        plan.getDeliveryIds().stream()
                .filter(deliveryId -> statusOf(deliveryId) == DeliveryStatus.PLANNED)
                .forEach(deliveryService::release);
        return repository.save(plan);
    }

    private DeliveryStatus statusOf(UUID deliveryId) {
        return deliveryService.get(deliveryId, DeliveryAccess.unrestricted()).getStatus();
    }

    @Transactional(readOnly = true)
    public Page<RoutePlan> list(Optional<UUID> driverUserId, Pageable pageable) {
        if (driverUserId.isEmpty()) {
            return repository.findAll(pageable);
        }
        return driverService.findByUserId(driverUserId.get())
                .map(driver -> repository.findByDriverId(driver.getId(), pageable))
                .orElseGet(() -> Page.empty(pageable));
    }

    /** Entregas do plano, na ordem das paradas. */
    @Transactional(readOnly = true)
    public List<Delivery> deliveriesOf(UUID id, Optional<UUID> driverUserId) {
        return deliveryService.getAll(get(id, driverUserId).getDeliveryIds());
    }

    @Transactional(readOnly = true)
    public RoutePlan get(UUID id, Optional<UUID> driverUserId) {
        RoutePlan plan = repository.findById(id).orElseThrow(() -> new RoutePlanNotFoundException(id));
        if (driverUserId.isPresent()) {
            boolean ownPlan = driverService.findByUserId(driverUserId.get())
                    .map(Driver::getId)
                    .filter(plan.getDriverId()::equals)
                    .isPresent();
            if (!ownPlan) {
                throw new RoutePlanNotFoundException(id);
            }
        }
        return plan;
    }
}
