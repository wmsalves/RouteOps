package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.application.DeliveryRepository;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Clock;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
@WithMockUser(roles = "ADMIN")
class DeliveryControllerIT {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine");

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("routeops.security.jwt.secret", () -> "integration-test-secret-with-at-least-32-chars");
    }

    @Autowired
    MockMvc mockMvc;

    @Autowired
    JdbcTemplate jdbcTemplate;

    @Autowired
    DeliveryRepository deliveryRepository;

    @Autowired
    DeliveryService deliveryService;

    @Autowired
    Clock clock;

    @BeforeEach
    void cleanDatabase() {
        jdbcTemplate.update("DELETE FROM deliveries");
    }

    @Test
    void shouldCreateGetAndListDelivery() throws Exception {
        String response = createDelivery();
        String id = JsonTestHelper.stringValue(response, "id");

        mockMvc.perform(get("/api/v1/deliveries/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.status").value("CREATED"));

        mockMvc.perform(get("/api/v1/deliveries").param("page", "0").param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void shouldAdvanceAndCancelDelivery() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");

        mockMvc.perform(patch("/api/v1/deliveries/{id}/status", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PLANNED\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Delivery action not allowed"));
        plan(id);
        advance(id, "IN_TRANSIT");

        mockMvc.perform(post("/api/v1/deliveries/{id}/cancel", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void shouldReturnProblemDetailsForValidationFailure() throws Exception {
        mockMvc.perform(post("/api/v1/deliveries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"description\":\"\",\"priority\":\"HIGH\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.title").value("Request validation failed"))
                .andExpect(jsonPath("$.errors.description").exists())
                .andExpect(jsonPath("$.errors.deliveryAddress").exists());
    }

    @Test
    void shouldReturnNotFoundProblem() throws Exception {
        mockMvc.perform(get("/api/v1/deliveries/{id}", UUID.randomUUID()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Delivery not found"));
    }

    @Test
    void shouldRejectInvalidTransition() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");

        mockMvc.perform(patch("/api/v1/deliveries/{id}/status", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"IN_TRANSIT\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Invalid delivery status transition"));
    }

    @Test
    void shouldStartAtVersionZeroAndIncrementOnEveryChange() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");

        mockMvc.perform(get("/api/v1/deliveries/{id}", id))
                .andExpect(jsonPath("$.version").value(0));

        plan(id);

        mockMvc.perform(get("/api/v1/deliveries/{id}", id))
                .andExpect(jsonPath("$.version").value(1));
    }

    @Test
    void shouldUpdateDetailsAndRejectStaleVersion() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");

        mockMvc.perform(put("/api/v1/deliveries/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody(0)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("Updated supplies"))
                .andExpect(jsonPath("$.priority").value("LOW"))
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andExpect(jsonPath("$.version").value(1));

        mockMvc.perform(put("/api/v1/deliveries/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody(0)))
                .andExpect(status().isConflict())
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.title").value("Delivery version conflict"));
    }

    @Test
    void shouldRejectUpdateOnceInAPlan() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");
        plan(id);

        mockMvc.perform(put("/api/v1/deliveries/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody(1)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Delivery not editable"));
    }

    @Test
    void shouldRequireVersionOnUpdate() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");

        mockMvc.perform(put("/api/v1/deliveries/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody(0).replace("\"version\": 0", "\"version\": null")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.version").exists());
    }

    @Test
    void shouldFailWhenSavingAStaleCopy() throws Exception {
        UUID id = UUID.fromString(JsonTestHelper.stringValue(createDelivery(), "id"));
        Delivery first = deliveryRepository.findById(id).orElseThrow();
        Delivery stale = deliveryRepository.findById(id).orElseThrow();

        first.cancel(clock);
        deliveryRepository.save(first);
        stale.cancel(clock);

        assertThatThrownBy(() -> deliveryRepository.save(stale))
                .isInstanceOf(OptimisticLockingFailureException.class);
    }

    @Test
    void shouldFilterListByStatusAndPriority() throws Exception {
        String planned = JsonTestHelper.stringValue(createDelivery(), "id");
        plan(planned);
        createDelivery();

        mockMvc.perform(get("/api/v1/deliveries").param("status", "PLANNED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(planned));

        mockMvc.perform(get("/api/v1/deliveries").param("status", "PLANNED").param("priority", "LOW"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        mockMvc.perform(get("/api/v1/deliveries").param("priority", "HIGH"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void shouldRejectUnknownFilterValue() throws Exception {
        mockMvc.perform(get("/api/v1/deliveries").param("status", "LOST"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Invalid parameter"));
    }

    @Test
    void shouldExposeHealthAndOpenApi() throws Exception {
        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("RouteOps API"))
                .andExpect(jsonPath("$.paths['/api/v1/deliveries']").exists());
    }

    @Test
    void shouldCompleteADeliveryOnlyWithItsProof() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");
        plan(id);
        deliver(id, "{\"receivedBy\":\"Helena\"}").andExpect(status().isConflict());
        advance(id, "IN_TRANSIT");

        mockMvc.perform(patch("/api/v1/deliveries/{id}/status", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"DELIVERED\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Delivery action not allowed"));
        deliver(id, "{\"receivedBy\":\" \"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.receivedBy").exists());
        deliver(id, "{\"receivedBy\":\"Helena\",\"signature\":\"<svg>\"}").andExpect(status().isBadRequest());

        deliver(id, "{\"receivedBy\":\"Helena\",\"signature\":\"M10 10L20 25\"}").andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/deliveries/{id}", id))
                .andExpect(jsonPath("$.status").value("DELIVERED"))
                .andExpect(jsonPath("$.proof.receivedBy").value("Helena"))
                .andExpect(jsonPath("$.proof.signature").value("M10 10L20 25"))
                .andExpect(jsonPath("$.proof.deliveredAt").exists());
        deliver(id, "{\"receivedBy\":\"Other\"}").andExpect(status().isConflict());
    }

    private ResultActions deliver(String id, String body) throws Exception {
        return mockMvc.perform(post("/api/v1/deliveries/{id}/deliver", id)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void shouldFailAndRescheduleADelivery() throws Exception {
        String id = JsonTestHelper.stringValue(createDelivery(), "id");
        plan(id);
        advance(id, "IN_TRANSIT");

        mockMvc.perform(post("/api/v1/deliveries/{id}/fail", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"RECIPIENT_ABSENT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.failureReason").value("RECIPIENT_ABSENT"));

        String retry = mockMvc.perform(post("/api/v1/deliveries/{id}/reschedule", id))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andReturn().getResponse().getContentAsString();

        mockMvc.perform(get("/api/v1/deliveries/{id}", id))
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.rescheduledAs").value(JsonTestHelper.stringValue(retry, "id")));
        mockMvc.perform(post("/api/v1/deliveries/{id}/reschedule", id)).andExpect(status().isConflict());
    }

    @Test
    void shouldKeepTheDeliveryWindowAsInformedAndRejectAnInvertedOne() throws Exception {
        mockMvc.perform(get("/api/v1/deliveries/{id}", JsonTestHelper.stringValue(createDelivery(), "id")))
                .andExpect(jsonPath("$.windowStart").value("08:00:00"))
                .andExpect(jsonPath("$.windowEnd").value("18:00:00"));

        String id = JsonTestHelper.stringValue(createDelivery(), "id");
        mockMvc.perform(put("/api/v1/deliveries/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody(0).replace("\"version\"",
                                "\"windowStart\": \"12:00\", \"windowEnd\": \"09:00\", \"version\"")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void shouldValidateAnAddressSearchAndReportWhenItIsNotConfigured() throws Exception {
        mockMvc.perform(get("/api/v1/addresses").param("query", "ab"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/addresses").param("query", "Avenida Amazonas"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Address search unavailable"));
    }

    /** Pela API, só um plano de rota planeja uma entrega. */
    private void plan(String id) {
        deliveryService.plan(UUID.fromString(id));
    }

    private void advance(String id, String targetStatus) throws Exception {
        mockMvc.perform(patch("/api/v1/deliveries/{id}/status", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"%s\"}".formatted(targetStatus)))
                .andExpect(status().isOk());
    }

    private String updateBody(long version) {
        return """
                {
                  "description": "Updated supplies",
                  "deliveryAddress": "4 New Delivery Avenue, Belo Horizonte",
                  "deliveryLatitude": -19.920000,
                  "deliveryLongitude": -43.922000,
                  "priority": "LOW",
                  "weightKg": 120,
                  "version": %d
                }
                """.formatted(version);
    }

    private String createDelivery() throws Exception {
        return mockMvc.perform(post("/api/v1/deliveries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "description": "Medical supplies",
                                  "deliveryAddress": "2 Delivery Avenue, Belo Horizonte",
                                  "deliveryLatitude": -19.920000,
                                  "deliveryLongitude": -43.922000,
                                  "priority": "HIGH",
                                  "weightKg": 120
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().exists("Location"))
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andReturn().getResponse().getContentAsString();
    }
}
