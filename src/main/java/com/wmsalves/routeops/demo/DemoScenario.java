package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.deliveries.application.CreateDeliveryCommand;
import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.deliveries.domain.model.ProofOfDelivery;
import com.wmsalves.routeops.fleet.application.DriverService;
import com.wmsalves.routeops.fleet.application.VehicleService;
import com.wmsalves.routeops.fleet.domain.model.Driver;
import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import com.wmsalves.routeops.planning.application.CreateRoutePlanCommand;
import com.wmsalves.routeops.planning.application.PlanningSettings;
import com.wmsalves.routeops.planning.application.RoadNetwork;
import com.wmsalves.routeops.planning.application.RoutePlanRepository;
import com.wmsalves.routeops.planning.application.RoutePlanService;
import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import com.wmsalves.routeops.planning.domain.model.RoutePlanStatus;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority.HIGH;
import static com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority.LOW;
import static com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority.NORMAL;

/**
 * Um dia de operação fictício na região de Belo Horizonte. Usa os mesmos serviços da API, então os dados respeitam as
 * regras de negócio. As paradas previstas para antes do horário atual aparecem como entregues, com exceção de um
 * insucesso, de uma rota atrasada e das últimas paradas da rota do motorista que o visitante assume.
 */
@Component
@Profile({"dev", "demo"})
class DemoScenario {

    static final String OPERATOR_EMAIL = "operador@routeops.local";
    static final String DRIVER_EMAIL = "motorista@routeops.local";

    /** Nomes fictícios de quem recebe, repetidos em ordem. */
    private static final List<String> RECIPIENTS =
            List.of("Helena Souza", "Portaria, Sr. Amaral", "Rafael Nunes", "Cláudia Reis", "Recepção, Bianca");
    private static final List<String> SIGNATURES = List.of(
            "M40 82L52 40L60 30L62 44L56 78L70 58L84 56L86 74L98 60L110 58L112 76L126 40L132 28L130 52L128 78L144 60"
                    + "L156 62L154 78L170 64L186 60L204 70L236 56M36 96L120 90L240 86",
            "M48 40L72 32L88 44L78 60L56 64L84 70L92 86L70 94L50 88M104 78L116 58L126 76L138 56L148 78L166 50L172 34"
                    + "L168 80L186 62L198 78L214 60L250 66",
            "M50 90L58 34L82 30L88 48L62 60L92 90M104 82L112 64L124 66L122 82L134 66L146 82L156 40L152 84L172 66"
                    + "L186 84L200 64L228 72M60 104L230 96");

    private static final LocalTime MORNING = LocalTime.of(8, 0);
    private static final LocalTime AFTERNOON = LocalTime.of(13, 0);
    private static final LocalTime EVENING = LocalTime.of(18, 0);
    private static final int STOPS_LEFT_FOR_VISITOR = 2;

    private static final List<Route> ROUTES = List.of(
            new Route(new Crew("Marina Duarte", DRIVER_EMAIL, "RTA4B21", "Fiat Fiorino", 650, 70), List.of(
                    place("Kit de primeiros socorros", "Eldorado, Contagem", "-19.9410", "-44.0360", 40),
                    place("Material de escritório", "Gameleira, Belo Horizonte", "-19.9380", "-43.9880", 55),
                    place("Livros usados", "Calafate, Belo Horizonte", "-19.9240", "-43.9680", 70),
                    place("Cadeiras infantis", "Prado, Belo Horizonte", "-19.9240", "-43.9600", 60),
                    place("Café especial", "Barro Preto, Belo Horizonte", "-19.9230", "-43.9510", 30),
                    place("Impressora", "Lourdes, Belo Horizonte", "-19.9300", "-43.9440", 25),
                    place("Vinhos", "Gutierrez, Belo Horizonte", "-19.9370", "-43.9600", 45)), Script.FOR_VISITOR),
            new Route(new Crew("Caio Rezende", "caio@routeops.local", "QXM7C08", "Renault Master", 1400, 45), List.of(
                    place("Tintas", "Betânia, Belo Horizonte", "-19.9630", "-43.9970", 180),
                    place("Azulejos", "Estoril, Belo Horizonte", "-19.9640", "-43.9680", 320),
                    place("Mesa de jantar", "Buritis, Belo Horizonte", "-19.9750", "-43.9680", 90),
                    place("Luminárias", "Belvedere, Belo Horizonte", "-19.9750", "-43.9450", 35),
                    place("Tapetes", "Sion, Belo Horizonte", "-19.9550", "-43.9300", 60),
                    place("Quadros", "Savassi, Belo Horizonte", "-19.9380", "-43.9340", 40),
                    place("Cortinas", "Funcionários, Belo Horizonte", "-19.9320", "-43.9290", 30)), Script.WITH_PROBLEMS),
            new Route(new Crew("Otávio Lima", "otavio@routeops.local", "RVK9A12", "Fiat Ducato", 1500, 60), List.of(
                    place("Sacos de cimento", "Barreiro, Belo Horizonte", "-19.9757", "-44.0267", 400),
                    place("Telhas", "Milionários, Belo Horizonte", "-19.9830", "-44.0060", 350),
                    place("Caixa d'água", "Diamante, Belo Horizonte", "-19.9890", "-44.0190", 60),
                    place("Tubos de PVC", "Tirol, Belo Horizonte", "-19.9950", "-44.0350", 110),
                    place("Portas", "Lindéia, Belo Horizonte", "-19.9790", "-44.0530", 160),
                    place("Janelas", "Durval de Barros, Ibirité", "-19.9870", "-44.0620", 140)), Script.ON_TIME),
            new Route(new Crew("Jéssica Prado", "jessica@routeops.local", "SHN2F45", "Fiat Strada", 700, 90), List.of(
                    place("Ração premium", "Padre Eustáquio, Belo Horizonte", "-19.9150", "-43.9750", 80),
                    place("Aquário", "Caiçara, Belo Horizonte", "-19.9010", "-43.9700", 45),
                    place("Bicicleta", "Castelo, Belo Horizonte", "-19.8800", "-44.0000", 20),
                    place("Mudas de plantas", "Ouro Preto, Belo Horizonte", "-19.8710", "-43.9830", 35),
                    place("Esteira", "Jaraguá, Belo Horizonte", "-19.8600", "-43.9500", 110)), Script.ON_TIME),
            new Route(new Crew("Davi Moreira", "davi@routeops.local", "QOP5G33", "VW Saveiro", 700, 40), List.of(
                    afternoon("Peças de moto", "Centro, Contagem", "-19.9320", "-44.0540", 60),
                    afternoon("Ferramentas", "Riacho das Pedras, Contagem", "-19.9560", "-44.0420", 90),
                    afternoon("Pneus", "Jardim Teresópolis, Betim", "-19.9680", "-44.1200", 120),
                    afternoon("Compressor", "Centro, Betim", "-19.9680", "-44.1980", 75)), Script.ON_TIME));

    /** Entregas que ainda esperam uma rota. */
    private static final List<DeliveryDetails> WAITING = List.of(
            waiting("Vacinas refrigeradas", "Tirol, Belo Horizonte", "-19.9950", "-44.0350", HIGH, 40, MORNING, LocalTime.of(10, 0)),
            waiting("Material hospitalar", "Santa Efigênia, Belo Horizonte", "-19.9200", "-43.9220", HIGH, 120, MORNING, LocalTime.of(11, 0)),
            waiting("Peças automotivas", "Barreiro, Belo Horizonte", "-19.9757", "-44.0267", NORMAL, 210, MORNING, EVENING),
            waiting("Livros didáticos", "Buritis, Belo Horizonte", "-19.9750", "-43.9680", NORMAL, 95, MORNING, EVENING),
            waiting("Toners", "Centro, Belo Horizonte", "-19.9190", "-43.9386", NORMAL, 75, MORNING, EVENING),
            waiting("Uniformes", "Cidade Nova, Belo Horizonte", "-19.8900", "-43.9250", NORMAL, 110, MORNING, EVENING),
            waiting("Ração", "Eldorado, Contagem", "-19.9410", "-44.0360", NORMAL, 320, MORNING, EVENING),
            waiting("Cafeteiras", "Savassi, Belo Horizonte", "-19.9380", "-43.9340", LOW, 60, MORNING, EVENING),
            waiting("Móveis desmontados", "Castelo, Belo Horizonte", "-19.8800", "-44.0000", LOW, 260, MORNING, EVENING));

    private final UserService userService;
    private final DriverService driverService;
    private final VehicleService vehicleService;
    private final DeliveryService deliveryService;
    private final RoutePlanService routePlanService;
    private final RoutePlanRepository routePlans;
    private final RoadNetwork roadNetwork;
    private final PlanningSettings settings;
    private final Clock clock;

    DemoScenario(UserService userService, DriverService driverService, VehicleService vehicleService,
                 DeliveryService deliveryService, RoutePlanService routePlanService, RoutePlanRepository routePlans,
                 RoadNetwork roadNetwork, PlanningSettings settings, Clock clock) {
        this.userService = userService;
        this.driverService = driverService;
        this.vehicleService = vehicleService;
        this.deliveryService = deliveryService;
        this.routePlanService = routePlanService;
        this.routePlans = routePlans;
        this.roadNetwork = roadNetwork;
        this.settings = settings;
        this.clock = clock;
    }

    /** Contas usadas pelo cenário; as que já existem são mantidas quando os dados são refeitos. */
    static List<String> emails() {
        return Stream.concat(Stream.of(OPERATOR_EMAIL), ROUTES.stream().map(route -> route.crew().email())).toList();
    }

    LocalDateTime now() {
        return LocalDateTime.ofInstant(clock.instant(), settings.timeZone());
    }

    /**
     * Traz de uma vez os caminhos entre todos os endereços do cenário. Criar as rotas depois não chama o servidor de
     * rotas, então ninguém o espera com o banco bloqueado. Se ele falhar, as rotas usam a linha reta.
     */
    void loadStreets() {
        Stream<DeliveryDetails> planned = ROUTES.stream().flatMap(route -> route.places().stream());
        List<GeoPoint> points = Stream.concat(Stream.of(settings.depotLocation()), Stream.concat(planned, WAITING.stream())
                .map(details -> new GeoPoint(details.latitude().doubleValue(), details.longitude().doubleValue()))).toList();
        roadNetwork.travelBetween(points, List.of());
    }

    /** Exige um banco sem motoristas, veículos nem entregas. */
    @Transactional
    void create(Supplier<String> passwords) {
        findOrCreateUser(OPERATOR_EMAIL, Role.OPERATOR, passwords);
        for (Route route : ROUTES) {
            Crew crew = route.crew();
            UUID userId = findOrCreateUser(crew.email(), Role.DRIVER, passwords).getId();
            // Onze dígitos, como em uma CNH, mas baixos demais para serem de alguém.
            String licenseNumber = "%011d".formatted(ROUTES.indexOf(route) + 1);
            UUID driverId = driverService.create(userId, crew.driverName(), licenseNumber).getId();
            UUID vehicleId = vehicleService.create(crew.plate(), crew.model(), crew.capacityKg()).getId();
            plan(route, driverId, vehicleId);
        }

        WAITING.forEach(details -> deliveryService.create(new CreateDeliveryCommand(details)));
    }

    /**
     * Faz as rotas do cenário acompanharem o relógio. A do visitante fica como ele deixou, e as rotas que os visitantes
     * criaram também não mudam.
     */
    @Transactional
    void advance() {
        List<RoutePlan> today = routePlans.findByPlannedDate(now().toLocalDate());
        for (Route route : ROUTES) {
            if (route.script() != Script.FOR_VISITOR) {
                scenarioPlan(route, today).ifPresent(plan -> play(plan, route.script()));
            }
        }
    }

    /** Cria outra rota para o motorista do visitante se a anterior já terminou ou foi cancelada. */
    @Transactional
    void ensureRouteForVisitor() {
        List<RoutePlan> open = routePlans.findByPlannedDate(now().toLocalDate()).stream()
                .filter(plan -> plan.getStatus().isOpen())
                .toList();
        for (Route route : ROUTES) {
            if (route.script() != Script.FOR_VISITOR) {
                continue;
            }
            driverOf(route).ifPresent(driver -> {
                UUID vehicleId = routePlans.findByDriverId(driver.getId(), Pageable.unpaged()).stream()
                        .min(Comparator.comparing(RoutePlan::getCreatedAt)).orElseThrow().getVehicleId();
                // Um operador pode ter reservado o motorista ou o veículo para outra rota.
                boolean available = open.stream().noneMatch(plan ->
                        plan.getDriverId().equals(driver.getId()) || plan.getVehicleId().equals(vehicleId));
                if (available) {
                    plan(route, driver.getId(), vehicleId);
                }
            });
        }
    }

    /**
     * A última parada aberta do motorista do visitante, que pode encerrá-la em outra aba e ver o rastreio mudar. Se um
     * operador mexeu nessa rota, serve qualquer entrega de hoje que ainda não chegou.
     */
    @Transactional(readOnly = true)
    UUID deliveryToTrack() {
        Optional<UUID> visitorsDriver = ROUTES.stream().filter(route -> route.script() == Script.FOR_VISITOR)
                .findFirst().flatMap(this::driverOf).map(Driver::getId);
        return routePlans.findByPlannedDate(now().toLocalDate()).stream()
                .filter(plan -> plan.getStatus().isOpen())
                .sorted(Comparator.comparing(plan -> !Optional.of(plan.getDriverId()).equals(visitorsDriver)))
                .flatMap(plan -> plan.getDeliveryIds().reversed().stream())
                .filter(deliveryId -> !statusOf(deliveryId).isFinished())
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                        "No delivery of the demonstration is on its way now"));
    }

    private User findOrCreateUser(String email, Role role, Supplier<String> passwords) {
        return userService.findByEmail(email)
                .orElseGet(() -> userService.create(new CreateUserCommand(email, passwords.get(), role)));
    }

    private Optional<Driver> driverOf(Route route) {
        return userService.findByEmail(route.crew().email()).flatMap(user -> driverService.findByUserId(user.getId()));
    }

    /** A primeira rota do motorista no dia: as seguintes foram criadas por visitantes. */
    private Optional<RoutePlan> scenarioPlan(Route route, List<RoutePlan> today) {
        return driverOf(route).flatMap(driver -> today.stream()
                .filter(plan -> plan.getDriverId().equals(driver.getId()))
                .min(Comparator.comparing(RoutePlan::getCreatedAt)));
    }

    private void plan(Route route, UUID driverId, UUID vehicleId) {
        List<DeliveryDetails> places = route.places();
        List<UUID> deliveryIds = IntStream.range(0, places.size())
                .mapToObj(index -> opening(places.get(index), index * route.crew().minutesBetweenStops()))
                .map(details -> deliveryService.create(new CreateDeliveryCommand(details)).getId())
                .toList();
        play(routePlanService.create(
                new CreateRoutePlanCommand(driverId, vehicleId, now().toLocalDate(), deliveryIds)), route.script());
    }

    /** Pode ser repetido: só avança o que ainda não aconteceu, e respeita o que um visitante já mudou. */
    private void play(RoutePlan plan, Script script) {
        LocalTime now = now().toLocalTime();
        List<PlannedStop> stops = plan.getStops();
        RoutePlanStatus status = plan.getStatus();
        if (status == RoutePlanStatus.PLANNED && now.isAfter(stops.getFirst().plannedArrival().minusMinutes(10))) {
            status = routePlanService.start(plan.getId(), Optional.empty()).getStatus();
        }
        if (status != RoutePlanStatus.IN_PROGRESS) {
            return;
        }
        int reachable = switch (script) {
            case ON_TIME -> stops.size();
            case WITH_PROBLEMS -> 4;
            case FOR_VISITOR -> stops.size() - STOPS_LEFT_FOR_VISITOR;
        };
        for (int index = 0; index < reachable; index++) {
            UUID deliveryId = stops.get(index).deliveryId();
            if (!stops.get(index).plannedArrival().isBefore(now) || statusOf(deliveryId) != DeliveryStatus.IN_TRANSIT) {
                continue;
            }
            if (script == Script.WITH_PROBLEMS && index == 2) {
                deliveryService.fail(deliveryId, FailureReason.RECIPIENT_ABSENT, DeliveryAccess.unrestricted());
            } else {
                deliveryService.deliver(deliveryId, proof(index, stops.get(index).plannedArrival(), now),
                        DeliveryAccess.unrestricted());
            }
        }
        if (stops.stream().allMatch(stop -> statusOf(stop.deliveryId()).isFinished())) {
            routePlanService.complete(plan.getId(), Optional.empty());
        }
    }

    /** Perto do horário previsto: refeitos no meio do dia, os dados mostrariam tudo entregue no mesmo minuto. */
    private ProofOfDelivery proof(int index, LocalTime plannedArrival, LocalTime now) {
        LocalTime arrival = plannedArrival.plusMinutes(2 + index * 3L % 7);
        LocalTime received = arrival.isBefore(now) ? arrival : now;
        // Uma em cada quatro fica sem assinatura, como acontece na rua.
        String signature = index % 4 == 3 ? null : SIGNATURES.get(index % SIGNATURES.size());
        return new ProofOfDelivery(RECIPIENTS.get(index % RECIPIENTS.size()), signature,
                now().toLocalDate().atTime(received).atZone(settings.timeZone()).toInstant());
    }

    private DeliveryStatus statusOf(UUID deliveryId) {
        return deliveryService.get(deliveryId, DeliveryAccess.unrestricted()).getStatus();
    }

    /** Abre a janela mais tarde a cada parada, para a rota ocupar o dia e o painel ter movimento a qualquer hora. */
    private static DeliveryDetails opening(DeliveryDetails details, int minutesLater) {
        return new DeliveryDetails(details.description(), details.address(), details.latitude(), details.longitude(),
                details.priority(), details.weightKg(), details.windowStart().plusMinutes(minutesLater),
                details.windowEnd());
    }

    private static DeliveryDetails place(String description, String address, String latitude, String longitude,
                                         int weightKg) {
        return new DeliveryDetails(description, address, new BigDecimal(latitude), new BigDecimal(longitude), NORMAL,
                weightKg, MORNING, EVENING);
    }

    private static DeliveryDetails waiting(String description, String address, String latitude, String longitude,
                                           DeliveryPriority priority, int weightKg, LocalTime windowStart,
                                           LocalTime windowEnd) {
        return new DeliveryDetails(description, address, new BigDecimal(latitude), new BigDecimal(longitude), priority,
                weightKg, windowStart, windowEnd);
    }

    private static DeliveryDetails afternoon(String description, String address, String latitude, String longitude,
                                             int weightKg) {
        return new DeliveryDetails(description, address, new BigDecimal(latitude), new BigDecimal(longitude), NORMAL,
                weightKg, AFTERNOON, EVENING);
    }

    private enum Script { ON_TIME, WITH_PROBLEMS, FOR_VISITOR }

    private record Route(Crew crew, List<DeliveryDetails> places, Script script) {
    }

    private record Crew(String driverName, String email, String plate, String model, int capacityKg,
                        int minutesBetweenStops) {
    }
}
