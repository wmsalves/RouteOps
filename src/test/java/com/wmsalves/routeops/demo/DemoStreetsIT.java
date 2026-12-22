package com.wmsalves.routeops.demo;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

/** Sobe a demonstração com um servidor de rotas falso, em que todo trecho mede um quilômetro. */
@SpringBootTest
@ActiveProfiles("demo")
@Testcontainers(disabledWithoutDocker = true)
class DemoStreetsIT {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine");

    /** Uma entrada por chamada: se o banco da demonstração estava livre naquele momento. */
    static final List<Boolean> DATABASE_FREE = new CopyOnWriteArrayList<>();

    static HttpServer streets;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) throws IOException {
        streets = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        streets.createContext("/table/v1/driving/", DemoStreetsIT::answerTable);
        streets.start();
        registry.add("routeops.routing.url", () -> "http://127.0.0.1:" + streets.getAddress().getPort());
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("routeops.security.jwt.secret", () -> "integration-test-secret-with-at-least-32-chars");
    }

    @AfterAll
    static void stopStreets() {
        streets.stop(0);
    }

    @Autowired
    DemoEnvironment environment;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void asksForTheStreetsOnceAndBeforeLockingTheDatabase() {
        assertThat(DATABASE_FREE).containsExactly(true);
        assertThat(jdbc.queryForList("SELECT distance_km FROM route_plans ORDER BY distance_km", Double.class))
                .containsExactly(4.0, 5.0, 6.0, 7.0, 7.0);

        environment.refresh();

        assertThat(DATABASE_FREE).hasSize(1);
    }

    private static void answerTable(HttpExchange exchange) throws IOException {
        DATABASE_FREE.add(isDatabaseFree());
        int points = exchange.getRequestURI().getPath().split(";").length;
        String matrix = Collections.nCopies(points, Collections.nCopies(points, 1000)).toString();
        String durations = Collections.nCopies(points, Collections.nCopies(points, 60)).toString();
        byte[] body = "{\"code\":\"Ok\",\"distances\":%s,\"durations\":%s}".formatted(matrix, durations)
                .getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(200, body.length);
        exchange.getResponseBody().write(body);
        exchange.close();
    }

    private static boolean isDatabaseFree() {
        try (var connection = DriverManager.getConnection(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(),
                POSTGRES.getPassword()); var statement = connection.createStatement()) {
            statement.executeQuery("SELECT created_for FROM demo_state FOR UPDATE NOWAIT");
            return true;
        } catch (SQLException exception) {
            return false;
        }
    }
}
