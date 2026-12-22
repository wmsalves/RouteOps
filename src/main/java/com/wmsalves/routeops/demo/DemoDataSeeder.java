package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.deliveries.application.CreateDeliveryCommand;
import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.fleet.application.DriverService;
import com.wmsalves.routeops.fleet.application.VehicleService;
import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.planning.application.CreateRoutePlanCommand;
import com.wmsalves.routeops.planning.application.PlanningSettings;
import com.wmsalves.routeops.planning.application.RoutePlanService;
import com.wmsalves.routeops.planning.domain.model.PlannedStop;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;

import static com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority.HIGH;
import static com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority.LOW;
import static com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority.NORMAL;

/**
 * Preenche um banco de desenvolvimento vazio com um dia de operação fictício na região de Belo Horizonte.
 * Usa os mesmos serviços da API, então os dados respeitam as regras de negócio. As paradas previstas para antes do
 * horário atual aparecem como entregues, com exceção de um insucesso e de uma rota atrasada.
 */
@Component
@Profile("dev")
class DemoDataSeeder implements ApplicationRunner {

    /** Pública de propósito, como as demais credenciais do perfil dev. */
    private static final String PASSWORD = "routeops-dev-password";
    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private static final LocalTime MORNING = LocalTime.of(8, 0);
    private static final LocalTime AFTERNOON = LocalTime.of(13, 0);
    private static final LocalTime EVENING = LocalTime.of(18, 0);

    private final UserService userService;
    private final DriverService driverService;
    private final VehicleService vehicleService;
    private final DeliveryService deliveryService;
    private final RoutePlanService routePlanService;
    private final PlanningSettings settings;
    private final Clock clock;

    DemoDataSeeder(UserService userService, DriverService driverService, VehicleService vehicleService,
                   DeliveryService deliveryService, RoutePlanService routePlanService, PlanningSettings settings,
                   Clock clock) {
        this.userService = userService;
        this.driverService = driverService;
        this.vehicleService = vehicleService;
        this.deliveryService = deliveryService;
        this.routePlanService = routePlanService;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!vehicleService.list(PageRequest.of(0, 1)).isEmpty()) {
            return;
        }
        userService.create(new CreateUserCommand("operador@routeops.local", PASSWORD, Role.OPERATOR));

        createRoute(new Crew("Marina Duarte", "motorista@routeops.local", "RTA4B21", "Fiat Fiorino", 650, 70), List.of(
                place("Kit de primeiros socorros", "Eldorado, Contagem", "-19.9410", "-44.0360", 40),
                place("Material de escritório", "Gameleira, Belo Horizonte", "-19.9380", "-43.9880", 55),
                place("Livros usados", "Calafate, Belo Horizonte", "-19.9240", "-43.9680", 70),
                place("Cadeiras infantis", "Prado, Belo Horizonte", "-19.9240", "-43.9600", 60),
                place("Café especial", "Barro Preto, Belo Horizonte", "-19.9230", "-43.9510", 30),
                place("Impressora", "Lourdes, Belo Horizonte", "-19.9300", "-43.9440", 25),
                place("Vinhos", "Gutierrez, Belo Horizonte", "-19.9370", "-43.9600", 45)), Script.ON_TIME);
        createRoute(new Crew("Caio Rezende", "caio@routeops.local", "QXM7C08", "Renault Master", 1400, 45), List.of(
                place("Tintas", "Betânia, Belo Horizonte", "-19.9630", "-43.9970", 180),
                place("Azulejos", "Estoril, Belo Horizonte", "-19.9640", "-43.9680", 320),
                place("Mesa de jantar", "Buritis, Belo Horizonte", "-19.9750", "-43.9680", 90),
                place("Luminárias", "Belvedere, Belo Horizonte", "-19.9750", "-43.9450", 35),
                place("Tapetes", "Sion, Belo Horizonte", "-19.9550", "-43.9300", 60),
                place("Quadros", "Savassi, Belo Horizonte", "-19.9380", "-43.9340", 40),
                place("Cortinas", "Funcionários, Belo Horizonte", "-19.9320", "-43.9290", 30)), Script.WITH_PROBLEMS);
        createRoute(new Crew("Otávio Lima", "otavio@routeops.local", "RVK9A12", "Fiat Ducato", 1500, 60), List.of(
                place("Sacos de cimento", "Barreiro, Belo Horizonte", "-19.9757", "-44.0267", 400),
                place("Telhas", "Milionários, Belo Horizonte", "-19.9830", "-44.0060", 350),
                place("Caixa d'água", "Diamante, Belo Horizonte", "-19.9890", "-44.0190", 60),
                place("Tubos de PVC", "Tirol, Belo Horizonte", "-19.9950", "-44.0350", 110),
                place("Portas", "Lindéia, Belo Horizonte", "-19.9790", "-44.0530", 160),
                place("Janelas", "Durval de Barros, Ibirité", "-19.9870", "-44.0620", 140)), Script.ON_TIME);
        createRoute(new Crew("Jéssica Prado", "jessica@routeops.local", "SHN2F45", "Fiat Strada", 700, 90), List.of(
                place("Ração premium", "Padre Eustáquio, Belo Horizonte", "-19.9150", "-43.9750", 80),
                place("Aquário", "Caiçara, Belo Horizonte", "-19.9010", "-43.9700", 45),
                place("Bicicleta", "Castelo, Belo Horizonte", "-19.8800", "-44.0000", 20),
                place("Mudas de plantas", "Ouro Preto, Belo Horizonte", "-19.8710", "-43.9830", 35),
                place("Esteira", "Jaraguá, Belo Horizonte", "-19.8600", "-43.9500", 110)), Script.ON_TIME);
        createRoute(new Crew("Davi Moreira", "davi@routeops.local", "QOP5G33", "VW Saveiro", 700, 40), List.of(
                afternoon("Peças de moto", "Centro, Contagem", "-19.9320", "-44.0540", 60),
                afternoon("Ferramentas", "Riacho das Pedras, Contagem", "-19.9560", "-44.0420", 90),
                afternoon("Pneus", "Jardim Teresópolis, Betim", "-19.9680", "-44.1200", 120),
                afternoon("Compressor", "Centro, Betim", "-19.9680", "-44.1980", 75)), Script.ON_TIME);

        createDelivery("Vacinas refrigeradas", "Tirol, Belo Horizonte", "-19.9950", "-44.0350", HIGH, 40, MORNING, LocalTime.of(10, 0));
        createDelivery("Material hospitalar", "Santa Efigênia, Belo Horizonte", "-19.9200", "-43.9220", HIGH, 120, MORNING, LocalTime.of(11, 0));
        createDelivery("Peças automotivas", "Barreiro, Belo Horizonte", "-19.9757", "-44.0267", NORMAL, 210, MORNING, EVENING);
        createDelivery("Livros didáticos", "Buritis, Belo Horizonte", "-19.9750", "-43.9680", NORMAL, 95, MORNING, EVENING);
        createDelivery("Toners", "Centro, Belo Horizonte", "-19.9190", "-43.9386", NORMAL, 75, MORNING, EVENING);
        createDelivery("Uniformes", "Cidade Nova, Belo Horizonte", "-19.8900", "-43.9250", NORMAL, 110, MORNING, EVENING);
        createDelivery("Ração", "Eldorado, Contagem", "-19.9410", "-44.0360", NORMAL, 320, MORNING, EVENING);
        createDelivery("Cafeteiras", "Savassi, Belo Horizonte", "-19.9380", "-43.9340", LOW, 60, MORNING, EVENING);
        createDelivery("Móveis desmontados", "Castelo, Belo Horizonte", "-19.8800", "-44.0000", LOW, 260, MORNING, EVENING);
        log.info("Created the demonstration data; sign in as operador@routeops.local or motorista@routeops.local");
    }

    private void createRoute(Crew crew, List<DeliveryDetails> places, Script script) {
        UUID userId = userService.create(new CreateUserCommand(crew.email(), PASSWORD, Role.DRIVER)).getId();
        UUID driverId = driverService.create(userId, crew.driverName(), "CNH-" + crew.plate()).getId();
        UUID vehicleId = vehicleService.create(crew.plate(), crew.model(), crew.capacityKg()).getId();
        List<UUID> deliveryIds = IntStream.range(0, places.size())
                .mapToObj(index -> opening(places.get(index), index * crew.minutesBetweenStops()))
                .map(details -> deliveryService.create(new CreateDeliveryCommand(details)).getId())
                .toList();
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), settings.timeZone());
        RoutePlan plan = routePlanService.create(
                new CreateRoutePlanCommand(driverId, vehicleId, now.toLocalDate(), deliveryIds));
        LocalTime firstArrival = plan.getStops().getFirst().plannedArrival();
        if (now.toLocalTime().isAfter(firstArrival.minusMinutes(10))) {
            routePlanService.start(plan.getId(), Optional.empty());
            play(plan, now.toLocalTime(), script);
        }
    }

    private void play(RoutePlan plan, LocalTime now, Script script) {
        List<PlannedStop> stops = plan.getStops();
        int reachable = script == Script.WITH_PROBLEMS ? 4 : stops.size();
        int finished = 0;
        for (PlannedStop stop : stops.subList(0, reachable)) {
            if (!stop.plannedArrival().isBefore(now)) {
                break;
            }
            if (script == Script.WITH_PROBLEMS && finished == 2) {
                deliveryService.fail(stop.deliveryId(), FailureReason.RECIPIENT_ABSENT, DeliveryAccess.unrestricted());
            } else {
                deliveryService.changeStatus(stop.deliveryId(), DeliveryStatus.DELIVERED, DeliveryAccess.unrestricted());
            }
            finished++;
        }
        if (finished == stops.size()) {
            routePlanService.complete(plan.getId(), Optional.empty());
        }
    }

    private void createDelivery(String description, String address, String latitude, String longitude,
                                DeliveryPriority priority, int weightKg, LocalTime windowStart, LocalTime windowEnd) {
        deliveryService.create(new CreateDeliveryCommand(new DeliveryDetails(description, address,
                new BigDecimal(latitude), new BigDecimal(longitude), priority, weightKg, windowStart, windowEnd)));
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

    private static DeliveryDetails afternoon(String description, String address, String latitude, String longitude,
                                             int weightKg) {
        return new DeliveryDetails(description, address, new BigDecimal(latitude), new BigDecimal(longitude), NORMAL,
                weightKg, AFTERNOON, EVENING);
    }

    private enum Script { ON_TIME, WITH_PROBLEMS }

    private record Crew(String driverName, String email, String plate, String model, int capacityKg,
                        int minutesBetweenStops) {
    }
}
