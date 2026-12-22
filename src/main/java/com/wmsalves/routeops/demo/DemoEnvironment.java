package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.identity.infrastructure.security.SecurityProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Mantém a demonstração pública: refaz os dados uma vez por dia e, no restante do tempo, faz as rotas acompanharem o
 * relógio. Um horário fixo não bastaria, porque a hospedagem pode estar suspensa nele.
 */
@Component
@EnableScheduling
@Profile("demo")
@Order(Ordered.HIGHEST_PRECEDENCE)
class DemoEnvironment implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoEnvironment.class);

    /** Na ordem em que as chaves estrangeiras permitem apagar. Os usuários ficam, para as sessões abertas valerem. */
    private static final List<String> REBUILT_TABLES =
            List.of("tracking_links", "route_plan_stops", "route_plans", "drivers", "vehicles", "deliveries");

    private final NamedParameterJdbcTemplate jdbc;
    private final DemoScenario scenario;
    private final TransactionTemplate transaction;

    DemoEnvironment(NamedParameterJdbcTemplate jdbc, DemoScenario scenario, SecurityProperties security,
                    PlatformTransactionManager transactionManager) {
        if (StringUtils.hasText(security.admin().email()) || StringUtils.hasText(security.admin().password())) {
            throw new IllegalStateException("The demo profile has no administrator; remove ADMIN_EMAIL and ADMIN_PASSWORD");
        }
        this.jdbc = jdbc;
        this.scenario = scenario;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    /** Uma falha aqui impede a aplicação de subir, por exemplo quando o banco não é da demonstração. */
    @Override
    public void run(ApplicationArguments args) {
        refresh();
    }

    @Scheduled(initialDelayString = "PT2M", fixedDelayString = "PT2M")
    public void refresh() {
        scenario.loadStreets();
        transaction.executeWithoutResult(status -> rebuildOrAdvance());
    }

    private void rebuildOrAdvance() {
        LocalDate today = scenario.now().toLocalDate();
        // A linha fica bloqueada para duas instâncias não refazerem os dados ao mesmo tempo.
        LocalDate createdFor = jdbc.queryForObject("SELECT created_for FROM demo_state FOR UPDATE",
                new MapSqlParameterSource(), LocalDate.class);
        requireDemoDatabase(createdFor);
        if (today.equals(createdFor)) {
            scenario.advance();
            scenario.ensureRouteForVisitor();
            return;
        }
        REBUILT_TABLES.forEach(table -> jdbc.getJdbcOperations().update("DELETE FROM " + table));
        // Ninguém conhece as senhas: a entrada na demonstração não passa por elas.
        scenario.create(() -> UUID.randomUUID().toString());
        jdbc.update("UPDATE demo_state SET created_for = :today", new MapSqlParameterSource("today", today));
        log.info("Rebuilt the demonstration data for {}", today);
    }

    /** Protege um banco real de ser apagado se o perfil for ativado por engano. */
    private void requireDemoDatabase(LocalDate createdFor) {
        boolean foreignUsers = count("SELECT COUNT(*) FROM users WHERE email NOT IN (:emails)") > 0;
        boolean foreignData = createdFor == null
                && REBUILT_TABLES.stream().anyMatch(table -> count("SELECT COUNT(*) FROM " + table) > 0);
        if (foreignUsers || foreignData) {
            throw new IllegalStateException("The demo profile erases its database every day, and this one has other data");
        }
    }

    private long count(String sql) {
        return jdbc.queryForObject(sql, new MapSqlParameterSource("emails", DemoScenario.emails()), Long.class);
    }
}
