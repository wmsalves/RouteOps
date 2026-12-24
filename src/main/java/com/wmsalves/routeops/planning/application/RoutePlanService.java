package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryFilter;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.fleet.application.DriverService;
import com.wmsalves.routeops.fleet.application.VehicleService;
import com.wmsalves.routeops.fleet.domain.model.Driver;
import com.wmsalves.routeops.fleet.domain.model.Vehicle;
import com.wmsalves.routeops.planning.application.RoadNetwork.RoadPath;
import com.wmsalves.routeops.planning.application.RoadNetwork.Travel;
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
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class RoutePlanService {

    private static final int MAX_NEARBY_DELIVERIES = 60;

    private final RoutePlanRepository repository;
    private final DriverService driverService;
    private final VehicleService vehicleService;
    private final DeliveryService deliveryService;
    private final RoadNetwork roadNetwork;
    private final PlanningSettings settings;
    private final TransactionTemplate transaction;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public RoutePlanService(RoutePlanRepository repository, DriverService driverService,
                            VehicleService vehicleService, DeliveryService deliveryService,
                            RoadNetwork roadNetwork, PlanningSettings settings,
                            PlatformTransactionManager transactionManager, ApplicationEventPublisher events,
                            Clock clock) {
        this.repository = repository;
        this.driverService = driverService;
        this.vehicleService = vehicleService;
        this.deliveryService = deliveryService;
        this.roadNetwork = roadNetwork;
        this.settings = settings;
        this.transaction = new TransactionTemplate(transactionManager);
        this.events = events;
        this.clock = clock;
    }

    /** Apenas calcula a sugestão: nada é salvo, e o operador decide se usa a ordem ao criar o plano. */
    public RouteSuggestion suggestOrder(List<UUID> deliveryIds) {
        List<RouteStop> stops = stopsOf(deliveryIds);
        RoutingProfile profile = settings.routingProfile(travelFor(stops).table());
        List<RouteStop> suggested = RouteOptimizer.optimize(stops, profile);
        return new RouteSuggestion(suggested.stream().map(RouteStop::deliveryId).toList(),
                RouteSchedule.of(stops, profile).distanceKm(), RouteSchedule.of(suggested, profile).distanceKm());
    }

    /** Prevê horários, distância e carga da ordem recebida, sem salvar nada. */
    public RouteEstimate estimate(List<UUID> deliveryIds) {
        List<RouteStop> stops = stopsOf(deliveryIds);
        Travel travel = travelFor(stops);
        RoutingProfile profile = settings.routingProfile(travel.table());
        return RouteEstimate.of(stops, RouteSchedule.of(stops, profile), profile.departure(), travel.approximate());
    }

    /** Traçado da ordem recebida, a partir do centro de distribuição. */
    public RoadPath pathOf(List<UUID> deliveryIds) {
        return pathThrough(stopsOf(deliveryIds));
    }

    public RoadPath pathOf(UUID id, Optional<UUID> driverUserId) {
        // Só a leitura fica na transação, pelo mesmo motivo de create.
        List<Delivery> deliveries = transaction.execute(status -> deliveriesOf(id, driverUserId));
        return pathThrough(deliveries.stream().map(RoutePlanService::toStop).toList());
    }

    private RoadPath pathThrough(List<RouteStop> stops) {
        return roadNetwork.pathThrough(withDepot(stops));
    }

    /**
     * Aproveita a consulta para trazer também as entregas da fila: quem monta uma rota costuma incluir várias delas
     * em seguida, e assim cada inclusão não depende de uma nova chamada ao servidor de rotas.
     */
    private Travel travelFor(List<RouteStop> stops) {
        List<GeoPoint> waiting = deliveryService.list(new DeliveryFilter(DeliveryStatus.CREATED, null),
                        PageRequest.of(0, MAX_NEARBY_DELIVERIES), DeliveryAccess.unrestricted())
                .map(delivery -> toStop(delivery).location()).getContent();
        return roadNetwork.travelBetween(withDepot(stops), waiting);
    }

    private List<GeoPoint> withDepot(List<RouteStop> stops) {
        return Stream.concat(Stream.of(settings.depotLocation()), stops.stream().map(RouteStop::location)).toList();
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
     * Consulta o servidor de rotas antes de abrir a transação, para uma resposta lenta não segurar uma conexão nem
     * os bloqueios do banco. Depois, tudo roda em uma única transação: se uma entrega não puder ser planejada,
     * nenhuma muda de status.
     */
    public RoutePlan create(CreateRoutePlanCommand command) {
        List<RouteStop> stops = stopsOf(command.deliveryIds());
        RouteSchedule schedule = RouteSchedule.of(stops, settings.routingProfile(travelFor(stops).table()));
        return transaction.execute(status -> save(command, stops, schedule));
    }

    /**
     * O motorista e o veículo ficam bloqueados, sempre nessa ordem, para duas criações simultâneas não reservarem a
     * mesma agenda.
     */
    private RoutePlan save(CreateRoutePlanCommand command, List<RouteStop> stops, RouteSchedule schedule) {
        driverService.getForPlanning(command.driverId());
        Vehicle vehicle = vehicleService.getForPlanning(command.vehicleId());
        ensureAvailable(command);
        if (!stopsOf(command.deliveryIds()).equals(stops)) {
            throw new RoutePlanConflictException("A delivery changed while the route was calculated; try again");
        }
        ensureFits(stops, schedule, vehicle);

        RoutePlan plan = RoutePlan.create(command.driverId(), command.vehicleId(), command.plannedDate(),
                schedule.arrivals().stream()
                        .map(arrival -> new PlannedStop(arrival.stop().deliveryId(), arrival.time())).toList(),
                schedule.distanceKm(), clock);
        plan.getDeliveryIds().forEach(deliveryService::plan);
        RoutePlan saved = repository.save(plan);
        events.publishEvent(new RoutePlanned(saved));
        return saved;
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

    /**
     * Entregas atrasadas de cada plano, pela mesma regra do painel. Planos encerrados ficam de fora: as entregas de um
     * plano cancelado podem estar em outro.
     */
    @Transactional(readOnly = true)
    public Map<UUID, Set<UUID>> lateDeliveriesOf(List<RoutePlan> plans) {
        List<RoutePlan> openPlans = plans.stream().filter(plan -> plan.getStatus().isOpen()).toList();
        if (openPlans.isEmpty()) {
            return Map.of();
        }
        LocalDateTime now = settings.now(clock);
        Map<UUID, DeliveryStatus> statuses = deliveryService
                .getAll(openPlans.stream().flatMap(plan -> plan.getDeliveryIds().stream()).distinct().toList()).stream()
                .collect(Collectors.toMap(Delivery::getId, Delivery::getStatus));
        return openPlans.stream().collect(Collectors.toMap(RoutePlan::getId, plan -> plan.getStops().stream()
                .filter(stop -> stop.isLate(statuses.get(stop.deliveryId()), plan.getPlannedDate(), now))
                .map(PlannedStop::deliveryId)
                .collect(Collectors.toSet())));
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
