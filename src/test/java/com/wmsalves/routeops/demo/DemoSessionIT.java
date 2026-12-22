package com.wmsalves.routeops.demo;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("demo")
@Testcontainers(disabledWithoutDocker = true)
class DemoSessionIT {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("routeops.security.jwt.secret", () -> "integration-test-secret-with-at-least-32-chars");
    }

    @Autowired
    MockMvc mockMvc;

    @Test
    void tellsTheConsoleThatThisIsTheDemo() throws Exception {
        mockMvc.perform(get("/api/v1/demo")).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true));
    }

    @Test
    void operatorSeesTheDayButNotTheUsers() throws Exception {
        String authorization = signIn("OPERATOR");

        mockMvc.perform(get("/api/v1/dashboard").header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.routes.length()").value(5));
        mockMvc.perform(get("/api/v1/users").header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isForbidden());
    }

    @Test
    void driverSeesOnlyTheirRoute() throws Exception {
        String authorization = signIn("DRIVER");

        mockMvc.perform(get("/api/v1/route-plans").header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mockMvc.perform(get("/api/v1/dashboard").header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsAnyOtherRole() throws Exception {
        requestSession("{\"role\":\"ADMIN\"}").andExpect(status().isBadRequest());
        requestSession("{}").andExpect(status().isBadRequest());
    }

    private String signIn(String role) throws Exception {
        String body = requestSession("{\"role\":\"%s\"}".formatted(role))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + JsonPath.read(body, "$.accessToken");
    }

    private ResultActions requestSession(String body) throws Exception {
        return mockMvc.perform(post("/api/v1/demo/sessions").contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
