package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.planning.application.RoutePlanService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("demo")
@Testcontainers(disabledWithoutDocker = true)
class DemoEnvironmentIT {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("routeops.security.jwt.secret", () -> "integration-test-secret-with-at-least-32-chars");
    }

    /** Os horários dos testes são UTC; a operação usa America/Sao_Paulo, três horas a menos. */
    static class MovableClock extends Clock {

        private Instant now = Instant.parse("2026-03-10T13:00:00Z");

        void moveTo(String instant) {
            now = Instant.parse(instant);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }

    @TestConfiguration
    static class ClockOverride {

        @Bean
        @Primary
        MovableClock movableClock() {
            return new MovableClock();
        }
    }

    @Autowired
    DemoEnvironment environment;

    @Autowired
    MovableClock clock;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    UserService userService;

    @Autowired
    RoutePlanService routePlanService;

    @Autowired
    DeliveryService deliveryService;

    @BeforeEach
    void rebuildAtTenInTheMorning() {
        jdbc.update("DELETE FROM users WHERE email LIKE '%@example.com'");
        jdbc.update("UPDATE demo_state SET created_for = DATE '2000-01-01'");
        clock.moveTo("2026-03-10T13:00:00Z");
        environment.refresh();
    }

    @Test
    void createsTheDayWithoutAnAdministrator() {
        assertThat(count("SELECT COUNT(*) FROM users WHERE role = 'ADMIN'")).isZero();
        assertThat(count("SELECT COUNT(*) FROM route_plans WHERE planned_date = DATE '2026-03-10'")).isEqualTo(5);
        assertThat(count("SELECT COUNT(*) FROM deliveries WHERE status = 'DELIVERED'")).isPositive();
        assertThat(count("SELECT COUNT(*) FROM deliveries WHERE status = 'DELIVERED' AND received_by IS NULL")).isZero();
        assertThat(count("SELECT COUNT(*) FROM deliveries WHERE status = 'CREATED'")).isEqualTo(9);
    }

    @Test
    void followsTheClockWithoutTouchingWhatVisitorsDid() {
        long deliveredInTheMorning = deliveredBy("jessica@routeops.local");
        long deliveredByVisitorsDriver = deliveredBy(DemoScenario.DRIVER_EMAIL);
        UUID cancelledByVisitor = jdbc.queryForObject(
                "SELECT id FROM deliveries WHERE status = 'CREATED' LIMIT 1", UUID.class);
        deliveryService.cancel(cancelledByVisitor);

        clock.moveTo("2026-03-10T20:00:00Z");
        environment.refresh();

        assertThat(deliveredBy("jessica@routeops.local")).isGreaterThan(deliveredInTheMorning);
        assertThat(deliveredBy(DemoScenario.DRIVER_EMAIL)).isEqualTo(deliveredByVisitorsDriver);
        assertThat(deliveryService.get(cancelledByVisitor, DeliveryAccess.unrestricted()).getStatus())
                .isEqualTo(DeliveryStatus.CANCELLED);
        assertThat(count("SELECT COUNT(*) FROM deliveries WHERE status = 'FAILED'")).isEqualTo(1);
    }

    @Test
    void leavesStopsForTheVisitorEvenAtNight() {
        jdbc.update("UPDATE demo_state SET created_for = DATE '2000-01-01'");
        clock.moveTo("2026-03-11T02:30:00Z");

        environment.refresh();

        assertThat(openStopsOfVisitorsDriver()).hasSize(2);
    }

    @Test
    void givesTheVisitorAnotherRouteAfterTheLastOneEnds() {
        UUID planId = jdbc.queryForObject("""
                SELECT p.id FROM route_plans p JOIN drivers d ON d.id = p.driver_id JOIN users u ON u.id = d.user_id
                WHERE u.email = ?""", UUID.class, DemoScenario.DRIVER_EMAIL);
        openStopsOfVisitorsDriver().forEach(id ->
                deliveryService.deliver(id, "Helena", null, DeliveryAccess.unrestricted()));
        routePlanService.complete(planId, Optional.empty());
        assertThat(openStopsOfVisitorsDriver()).isEmpty();

        environment.refresh();
        environment.refresh();

        assertThat(openStopsOfVisitorsDriver()).hasSizeGreaterThanOrEqualTo(2);
        assertThat(count("SELECT COUNT(*) FROM route_plans")).isEqualTo(6);
    }

    @Test
    void rebuildsTheDataOnTheNextDayAndKeepsTheUsers() {
        List<UUID> users = jdbc.queryForList("SELECT id FROM users ORDER BY id", UUID.class);
        UUID visitorsVehicle = UUID.randomUUID();
        jdbc.update("INSERT INTO vehicles (id, plate, model, capacity_kg, created_at) VALUES (?, 'VIS1T00', 'Moto', 20, now())",
                visitorsVehicle);

        clock.moveTo("2026-03-11T13:00:00Z");
        environment.refresh();

        assertThat(count("SELECT COUNT(*) FROM vehicles WHERE plate = 'VIS1T00'")).isZero();
        assertThat(count("SELECT COUNT(*) FROM route_plans WHERE planned_date <> DATE '2026-03-11'")).isZero();
        assertThat(count("SELECT COUNT(*) FROM route_plans")).isEqualTo(5);
        assertThat(jdbc.queryForList("SELECT id FROM users ORDER BY id", UUID.class)).isEqualTo(users);
    }

    @Test
    void refusesToEraseADatabaseWithOtherUsers() {
        userService.create(new CreateUserCommand("real@example.com", "correct-horse-battery", Role.ADMIN));
        clock.moveTo("2026-03-11T13:00:00Z");

        assertThatThrownBy(() -> environment.refresh()).isInstanceOf(IllegalStateException.class);

        assertThat(count("SELECT COUNT(*) FROM route_plans WHERE planned_date = DATE '2026-03-10'")).isEqualTo(5);
    }

    @Test
    void refusesToEraseDataThatTheDemoDidNotCreate() {
        jdbc.update("UPDATE demo_state SET created_for = NULL");

        assertThatThrownBy(() -> environment.refresh()).isInstanceOf(IllegalStateException.class);

        assertThat(count("SELECT COUNT(*) FROM route_plans")).isEqualTo(5);
        // Sem dados, o banco volta a ser aceito pelos próximos testes.
        for (String table : new String[]{"route_plan_stops", "route_plans", "drivers", "vehicles", "deliveries"}) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    private List<UUID> openStopsOfVisitorsDriver() {
        return jdbc.queryForList(stopsOf("d2.id") + " AND d2.status IN ('PLANNED', 'IN_TRANSIT')", UUID.class,
                DemoScenario.DRIVER_EMAIL);
    }

    private long deliveredBy(String email) {
        return jdbc.queryForObject(stopsOf("COUNT(*)") + " AND d2.status = 'DELIVERED'", Long.class, email);
    }

    private static String stopsOf(String columns) {
        return "SELECT " + columns + """
                 FROM deliveries d2 JOIN route_plan_stops s ON s.delivery_id = d2.id
                JOIN route_plans p ON p.id = s.route_plan_id JOIN drivers d ON d.id = p.driver_id
                JOIN users u ON u.id = d.user_id WHERE u.email = ?""";
    }

    private long count(String sql) {
        return jdbc.queryForObject(sql, Long.class);
    }
}
