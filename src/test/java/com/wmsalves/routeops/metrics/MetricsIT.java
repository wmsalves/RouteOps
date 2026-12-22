package com.wmsalves.routeops.metrics;

import com.jayway.jsonpath.JsonPath;
import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability(tracing = false)
@Testcontainers(disabledWithoutDocker = true)
class MetricsIT {

    private static final String METRICS_TOKEN = "metrics-token-with-at-least-32-characters";
    private static final String PASSWORD = "correct-horse-battery";

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("routeops.security.jwt.secret", () -> "integration-test-secret-with-at-least-32-chars");
        registry.add("routeops.metrics.token", () -> METRICS_TOKEN);
    }

    @Autowired
    MockMvc mockMvc;

    @Autowired
    UserService userService;

    @Test
    void showsWhatHappenedOnlyToWhoHasTheMetricsToken() throws Exception {
        userService.create(new CreateUserCommand("admin@example.com", PASSWORD, Role.ADMIN));
        String admin = JsonPath.read(mockMvc.perform(json(post("/api/v1/auth/login"),
                        "{\"email\":\"admin@example.com\",\"password\":\"%s\"}".formatted(PASSWORD)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.accessToken");
        String delivery = JsonPath.read(mockMvc.perform(authorized(json(post("/api/v1/deliveries"), """
                        {"description": "Books", "deliveryAddress": "2 Delivery Avenue", "deliveryLatitude": -19.9,
                         "deliveryLongitude": -43.9, "priority": "HIGH", "weightKg": 10}"""), admin))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        mockMvc.perform(authorized(post("/api/v1/deliveries/{id}/cancel", delivery), admin)).andExpect(status().isOk());

        mockMvc.perform(get("/actuator/prometheus")).andExpect(status().isUnauthorized());
        mockMvc.perform(authorized(get("/actuator/prometheus"), admin)).andExpect(status().isUnauthorized());
        // O token das métricas não abre mais nada.
        mockMvc.perform(authorized(get("/api/v1/deliveries"), METRICS_TOKEN)).andExpect(status().isUnauthorized());

        String metrics = mockMvc.perform(authorized(get("/actuator/prometheus"), METRICS_TOKEN))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(metrics)
                .contains("routeops_deliveries_finished_total{outcome=\"cancelled\",reason=\"none\"} 1.0")
                .contains("routeops_deliveries_delay_seconds_bucket", "http_server_requests_seconds_bucket")
                .contains("uri=\"/api/v1/deliveries/{id}/cancel\"")
                .doesNotContain(delivery, "Delivery Avenue", "admin@example.com");
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static MockHttpServletRequestBuilder authorized(MockHttpServletRequestBuilder request, String token) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }
}
