package com.wmsalves.routeops.planning.infrastructure.web;

import com.jayway.jsonpath.JsonPath;
import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class RoutePlanIT {

    private static final String PASSWORD = "correct-horse-battery";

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

    @Autowired
    JdbcTemplate jdbcTemplate;

    @Autowired
    UserService userService;

    private String operatorToken;
    private String driverToken;
    private String otherDriverToken;
    private String driverId;
    private String otherDriverId;
    private String vehicleId;
    private String otherVehicleId;

    @BeforeEach
    void setUp() throws Exception {
        for (String table : new String[]{"route_plan_stops", "route_plans", "drivers", "vehicles", "deliveries", "users"}) {
            jdbcTemplate.update("DELETE FROM " + table);
        }
        operatorToken = tokenFor(createUser("operator@example.com", Role.OPERATOR));
        driverToken = tokenFor(createUser("driver@example.com", Role.DRIVER));
        otherDriverToken = tokenFor(createUser("other@example.com", Role.DRIVER));
        driverId = createDriver(userId("driver@example.com"), "LICENSE-1");
        otherDriverId = createDriver(userId("other@example.com"), "LICENSE-2");
        vehicleId = createVehicle("ABC-1D23");
        otherVehicleId = createVehicle("XYZ-9K87");
    }

    @Test
    void shouldCreatePlanKeepStopOrderAndMoveDeliveriesToPlanned() throws Exception {
        String first = createDelivery();
        String second = createDelivery();

        String response = createPlan(driverId, second, first)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.plannedDate").value("2026-11-05"))
                .andExpect(jsonPath("$.deliveryIds[0]").value(second))
                .andExpect(jsonPath("$.deliveryIds[1]").value(first))
                .andReturn().getResponse().getContentAsString();
        String planId = JsonPath.read(response, "$.id");

        perform(get("/api/v1/route-plans/{id}", planId), operatorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveryIds[0]").value(second))
                .andExpect(jsonPath("$.deliveryIds[1]").value(first));
        perform(get("/api/v1/deliveries/{id}", first), operatorToken)
                .andExpect(jsonPath("$.status").value("PLANNED"));
    }

    @Test
    void shouldLeaveEveryDeliveryUntouchedWhenOneCannotBePlanned() throws Exception {
        String valid = createDelivery();
        String cancelled = createDelivery();
        perform(post("/api/v1/deliveries/{id}/cancel", cancelled), operatorToken).andExpect(status().isOk());

        createPlan(driverId, valid, cancelled)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Invalid delivery status transition"));

        perform(get("/api/v1/deliveries/{id}", valid), operatorToken)
                .andExpect(jsonPath("$.status").value("CREATED"));
        perform(get("/api/v1/route-plans"), operatorToken)
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void shouldRejectDeliveryAlreadyInAPlan() throws Exception {
        String delivery = createDelivery();
        createPlan(driverId, delivery).andExpect(status().isCreated());

        createPlan(otherDriverId, delivery).andExpect(status().isConflict());
    }

    @Test
    void shouldRejectUnknownReferencesAndRepeatedDeliveries() throws Exception {
        String delivery = createDelivery();

        createPlan(UUID.randomUUID().toString(), delivery)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Resource not found"));
        createPlan(driverId, UUID.randomUUID().toString())
                .andExpect(status().isNotFound());
        createPlan(driverId, delivery, delivery)
                .andExpect(status().isBadRequest());
        createPlan(driverId)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.deliveryIds").exists());
    }

    @Test
    void shouldLimitDriversToTheirOwnDeliveries() throws Exception {
        String assigned = createDelivery();
        String foreign = createDelivery();
        String unplanned = createDelivery();
        createPlan(driverId, assigned).andExpect(status().isCreated());
        createPlan(otherDriverId, foreign).andExpect(status().isCreated());

        perform(get("/api/v1/deliveries"), driverToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(assigned));
        perform(get("/api/v1/deliveries/{id}", assigned), driverToken).andExpect(status().isOk());
        perform(get("/api/v1/deliveries/{id}", foreign), driverToken).andExpect(status().isNotFound());
        perform(get("/api/v1/deliveries/{id}", unplanned), driverToken).andExpect(status().isNotFound());

        advance(assigned, driverToken).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("IN_TRANSIT"));
        advance(foreign, driverToken).andExpect(status().isNotFound());
        perform(get("/api/v1/deliveries/{id}", foreign), operatorToken)
                .andExpect(jsonPath("$.status").value("PLANNED"));
    }

    @Test
    void shouldShowNoDeliveriesToADriverWithoutAProfileOrPlan() throws Exception {
        createDelivery();
        String withoutProfile = tokenFor(createUser("new@example.com", Role.DRIVER));

        perform(get("/api/v1/deliveries"), withoutProfile)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        perform(get("/api/v1/deliveries"), otherDriverToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        perform(get("/api/v1/route-plans"), withoutProfile)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void shouldLimitDriversToTheirOwnPlansAndForbidManagingThem() throws Exception {
        String own = JsonPath.read(createPlan(driverId, createDelivery()).andReturn().getResponse().getContentAsString(), "$.id");
        String foreign = JsonPath.read(createPlan(otherDriverId, createDelivery()).andReturn().getResponse().getContentAsString(), "$.id");

        perform(get("/api/v1/route-plans"), driverToken)
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(own));
        perform(get("/api/v1/route-plans/{id}", own), driverToken).andExpect(status().isOk());
        perform(get("/api/v1/route-plans/{id}", foreign), driverToken).andExpect(status().isNotFound());
        perform(get("/api/v1/route-plans"), operatorToken).andExpect(jsonPath("$.totalElements").value(2));

        perform(post("/api/v1/route-plans").contentType(MediaType.APPLICATION_JSON).content("{}"), driverToken)
                .andExpect(status().isForbidden());
        perform(get("/api/v1/drivers"), driverToken).andExpect(status().isForbidden());
        perform(get("/api/v1/vehicles"), driverToken).andExpect(status().isForbidden());
    }

    @Test
    void shouldValidateDriversAndVehicles() throws Exception {
        String operatorId = userId("operator@example.com");

        perform(driverRequest(operatorId, "LICENSE-3"), operatorToken)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("User %s does not exist or does not have the DRIVER role".formatted(operatorId)));
        perform(driverRequest(UUID.randomUUID().toString(), "LICENSE-3"), operatorToken)
                .andExpect(status().isBadRequest());
        perform(driverRequest(userId("driver@example.com"), "LICENSE-3"), operatorToken)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Resource already registered"));

        perform(vehicleRequest("abc1d23"), operatorToken)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Resource already registered"));
        perform(get("/api/v1/vehicles/{id}", vehicleId), operatorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plate").value("ABC1D23"));
        perform(get("/api/v1/drivers/{id}", driverId), operatorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.licenseNumber").value("LICENSE-1"));
        perform(get("/api/v1/drivers"), operatorToken).andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void shouldStartAndCompleteAPlanAsItsDriver() throws Exception {
        String toDeliver = createDelivery();
        String toCancel = createDelivery();
        String planId = planIdOf(createPlan(driverId, toDeliver, toCancel));
        perform(post("/api/v1/deliveries/{id}/cancel", toCancel), operatorToken).andExpect(status().isOk());

        perform(post("/api/v1/route-plans/{id}/start", planId), driverToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.version").value(1));
        perform(get("/api/v1/deliveries/{id}", toDeliver), driverToken)
                .andExpect(jsonPath("$.status").value("IN_TRANSIT"));
        perform(get("/api/v1/deliveries/{id}", toCancel), operatorToken)
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        perform(post("/api/v1/route-plans/{id}/complete", planId), driverToken)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Route plan conflict"));

        perform(post("/api/v1/deliveries/{id}/deliver", toDeliver)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"receivedBy\":\"Helena\"}"), otherDriverToken).andExpect(status().isNotFound());
        perform(post("/api/v1/deliveries/{id}/deliver", toDeliver)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"receivedBy\":\"Helena\"}"), driverToken).andExpect(status().isOk());
        perform(post("/api/v1/route-plans/{id}/complete", planId), driverToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));
        perform(get("/api/v1/route-plans/{id}", planId), driverToken)
                .andExpect(jsonPath("$.deliveryIds.length()").value(2));
    }

    @Test
    void shouldLetAnyoneWithTheLinkFollowADeliveryAndNothingElse() throws Exception {
        String first = createDelivery();
        String tracked = createDelivery();
        String code = trackingCode(tracked);
        assertThat(code).hasSize(22).isEqualTo(trackingCode(tracked)).isNotEqualTo(trackingCode(first));
        track(code).andExpect(status().isOk())
                .andExpect(header().string("X-Robots-Tag", "noindex, nofollow"))
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andExpect(jsonPath("$.date").isEmpty());

        String planId = planIdOf(createPlan(driverId, first, tracked));
        track(code).andExpect(jsonPath("$.status").value("PLANNED"))
                .andExpect(jsonPath("$.date").value("2026-11-05"))
                .andExpect(jsonPath("$.expectedFrom").exists())
                .andExpect(jsonPath("$.stopsBefore").isEmpty());
        perform(post("/api/v1/route-plans/{id}/start", planId), driverToken).andExpect(status().isOk());
        track(code).andExpect(jsonPath("$.stopsBefore").value(1));
        deliver(first);
        track(code).andExpect(jsonPath("$.stopsBefore").value(0));

        deliver(tracked);
        String body = track(code).andExpect(jsonPath("$.status").value("DELIVERED"))
                .andExpect(jsonPath("$.finishedAt").exists())
                .andReturn().getResponse().getContentAsString();
        // A lista inteira, para um campo novo não se tornar público sem alguém decidir.
        assertThat(JsonPath.<java.util.Map<String, Object>>read(body, "$").keySet()).containsExactlyInAnyOrder(
                "description", "status", "date", "expectedFrom", "expectedUntil", "late", "stopsBefore",
                "failureReason", "newAttempt", "finishedAt");
        assertThat(body).doesNotContain("Helena", "Avenue", tracked);
    }

    @Test
    void shouldFollowTheNewAttemptAndExpireAWeekAfterTheEnd() throws Exception {
        String delivery = createDelivery();
        String code = trackingCode(delivery);
        String planId = planIdOf(createPlan(driverId, delivery));
        perform(post("/api/v1/route-plans/{id}/start", planId), driverToken).andExpect(status().isOk());
        perform(post("/api/v1/deliveries/{id}/fail", delivery).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"RECIPIENT_ABSENT\"}"), driverToken).andExpect(status().isOk());
        track(code).andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.failureReason").value("RECIPIENT_ABSENT"));

        String retry = JsonPath.read(perform(post("/api/v1/deliveries/{id}/reschedule", delivery), operatorToken)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        track(code).andExpect(jsonPath("$.status").value("CREATED")).andExpect(jsonPath("$.newAttempt").value(true));

        perform(post("/api/v1/deliveries/{id}/cancel", retry), operatorToken).andExpect(status().isOk());
        track(code).andExpect(jsonPath("$.status").value("CANCELLED"));
        jdbcTemplate.update("UPDATE deliveries SET updated_at = now() - INTERVAL '8 days' WHERE id = ?::uuid", retry);
        track(code).andExpect(status().isNotFound()).andExpect(jsonPath("$.title").value("Tracking link not found"));
        track("unknown").andExpect(status().isNotFound());
    }

    @Test
    void shouldCreateTrackingLinksOnlyForTheBackOffice() throws Exception {
        String delivery = createDelivery();
        createPlan(driverId, delivery).andExpect(status().isCreated());

        perform(post("/api/v1/deliveries/{id}/tracking-link", delivery), driverToken).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/deliveries/{id}/tracking-link", delivery)).andExpect(status().isUnauthorized());
        perform(post("/api/v1/deliveries/{id}/tracking-link", UUID.randomUUID()), operatorToken)
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/v1/demo/tracking")).andExpect(status().isNotFound());
    }

    private String trackingCode(String deliveryId) throws Exception {
        return JsonPath.read(perform(post("/api/v1/deliveries/{id}/tracking-link", deliveryId), operatorToken)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.code");
    }

    /** Sem token, como o destinatário. */
    private ResultActions track(String code) throws Exception {
        return mockMvc.perform(get("/api/v1/tracking/{code}", code));
    }

    private void deliver(String deliveryId) throws Exception {
        perform(post("/api/v1/deliveries/{id}/deliver", deliveryId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"receivedBy\":\"Helena\"}"), driverToken).andExpect(status().isOk());
    }

    @Test
    void shouldNotLetADriverOperateAnotherDriversPlan() throws Exception {
        String planId = planIdOf(createPlan(driverId, createDelivery()));

        perform(post("/api/v1/route-plans/{id}/start", planId), otherDriverToken).andExpect(status().isNotFound());
        perform(post("/api/v1/route-plans/{id}/complete", planId), otherDriverToken).andExpect(status().isNotFound());
        perform(post("/api/v1/route-plans/{id}/cancel", planId), driverToken).andExpect(status().isForbidden());
        perform(get("/api/v1/route-plans/{id}", planId), operatorToken)
                .andExpect(jsonPath("$.status").value("PLANNED"));
    }

    @Test
    void shouldCancelPlanReleaseDeliveriesAndAllowReplanning() throws Exception {
        String delivery = createDelivery();
        String cancelledDelivery = createDelivery();
        String planId = planIdOf(createPlan(driverId, delivery, cancelledDelivery));
        perform(post("/api/v1/deliveries/{id}/cancel", cancelledDelivery), operatorToken).andExpect(status().isOk());

        perform(post("/api/v1/route-plans/{id}/cancel", planId), operatorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        perform(get("/api/v1/deliveries/{id}", delivery), operatorToken)
                .andExpect(jsonPath("$.status").value("CREATED"));
        perform(get("/api/v1/deliveries/{id}", cancelledDelivery), operatorToken)
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        perform(get("/api/v1/deliveries/{id}", delivery), driverToken).andExpect(status().isNotFound());

        createPlan(otherDriverId, delivery).andExpect(status().isCreated());
        perform(get("/api/v1/deliveries/{id}", delivery), otherDriverToken).andExpect(status().isOk());
        perform(get("/api/v1/deliveries/{id}", delivery), driverToken).andExpect(status().isNotFound());
        perform(get("/api/v1/route-plans/{id}", planId), operatorToken)
                .andExpect(jsonPath("$.deliveryIds.length()").value(2));
    }

    @Test
    void shouldRefuseToCancelAPlanThatAlreadyStarted() throws Exception {
        String started = planIdOf(createPlan(driverId, createDelivery()));
        perform(post("/api/v1/route-plans/{id}/start", started), operatorToken).andExpect(status().isOk());
        perform(post("/api/v1/route-plans/{id}/cancel", started), operatorToken)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Route plan conflict"));

        String delivery = createDelivery();
        String advanced = planIdOf(createPlan(otherDriverId, delivery));
        advance(delivery, otherDriverToken).andExpect(status().isOk());
        perform(post("/api/v1/route-plans/{id}/cancel", advanced), operatorToken)
                .andExpect(status().isConflict());
        perform(get("/api/v1/route-plans/{id}", advanced), operatorToken)
                .andExpect(jsonPath("$.status").value("PLANNED"));
        perform(get("/api/v1/deliveries/{id}", delivery), operatorToken)
                .andExpect(jsonPath("$.status").value("IN_TRANSIT"));
    }

    @Test
    void shouldSuggestAShorterOrderWithoutChangingAnything() throws Exception {
        String near = createDeliveryAt("-19.93", "HIGH");
        String middle = createDeliveryAt("-19.90", "HIGH");
        String far = createDeliveryAt("-19.87", "HIGH");

        suggest(far, near, middle)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveryIds.length()").value(3))
                .andExpect(jsonPath("$.suggestedDistanceKm").isNumber())
                .andDo(result -> {
                    String json = result.getResponse().getContentAsString();
                    double original = ((Number) JsonPath.read(json, "$.originalDistanceKm")).doubleValue();
                    double suggested = ((Number) JsonPath.read(json, "$.suggestedDistanceKm")).doubleValue();
                    if (suggested >= original) {
                        throw new AssertionError("Expected %s to be shorter than %s".formatted(suggested, original));
                    }
                    String middleStop = JsonPath.read(json, "$.deliveryIds[1]");
                    if (!middleStop.equals(middle)) {
                        throw new AssertionError("Expected the middle delivery between the other two");
                    }
                });

        perform(get("/api/v1/deliveries/{id}", near), operatorToken)
                .andExpect(jsonPath("$.status").value("CREATED"));
        perform(get("/api/v1/route-plans"), operatorToken)
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void shouldPutHigherPrioritiesFirstInTheSuggestion() throws Exception {
        String low = createDeliveryAt("-19.93", "LOW");
        String high = createDeliveryAt("-19.87", "HIGH");

        suggest(low, high)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveryIds[0]").value(high))
                .andExpect(jsonPath("$.deliveryIds[1]").value(low));
    }

    @Test
    void shouldValidateSuggestionRequests() throws Exception {
        String delivery = createDelivery();

        suggest(delivery, delivery).andExpect(status().isBadRequest());
        suggest().andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.deliveryIds").exists());
        suggest(UUID.randomUUID().toString()).andExpect(status().isNotFound());
        perform(post("/api/v1/route-plans/route-suggestions")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryIds\":[\"%s\"]}".formatted(delivery)), driverToken)
                .andExpect(status().isForbidden());
    }

    @Test
    void shouldNotBookADriverOrVehicleTwiceOnTheSameDate() throws Exception {
        String planId = planIdOf(createPlan(driverId, createDelivery()));

        createPlanWith(driverId, otherVehicleId, createDelivery())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("The driver already has an open route plan on this date"));
        createPlanWith(otherDriverId, vehicleId, createDelivery())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("The vehicle already has an open route plan on this date"));

        perform(post("/api/v1/route-plans/{id}/cancel", planId), operatorToken).andExpect(status().isOk());
        createPlan(driverId, createDelivery()).andExpect(status().isCreated());
    }

    @Test
    void shouldRejectAnOverloadedVehicle() throws Exception {
        String delivery = createDelivery();

        createPlan(driverId, delivery, createDelivery(), createDelivery())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("The load of 300 kg exceeds the vehicle capacity of 250 kg"));
        perform(get("/api/v1/deliveries/{id}", delivery), operatorToken)
                .andExpect(jsonPath("$.status").value("CREATED"));
    }

    @Test
    void shouldEstimateAnOrderAndStoreTheSamePredictionInThePlan() throws Exception {
        String first = createDeliveryAt("-19.93", "HIGH");
        String second = createDeliveryAt("-19.90", "HIGH");

        String estimate = perform(post("/api/v1/route-plans/estimates")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryIds\":[\"%s\",\"%s\"]}".formatted(first, second)), operatorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.loadKg").value(200))
                .andExpect(jsonPath("$.stops[1].late").value(false))
                .andExpect(jsonPath("$.approximate").value(true))
                .andReturn().getResponse().getContentAsString();
        String arrival = JsonPath.read(estimate, "$.stops[1].arrival");

        createPlan(driverId, first, second)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stops[1].plannedArrival").value(arrival));
    }

    @Test
    void shouldCompleteAPlanWithAFailedDeliveryAndShowItOnTheDashboard() throws Exception {
        String delivery = createDelivery();
        String planId = planIdOf(createPlan(driverId, delivery));
        perform(post("/api/v1/route-plans/{id}/start", planId), driverToken).andExpect(status().isOk());

        perform(post("/api/v1/deliveries/{id}/fail", delivery)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"REFUSED\"}"), otherDriverToken)
                .andExpect(status().isNotFound());
        perform(post("/api/v1/deliveries/{id}/fail", delivery)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"REFUSED\"}"), driverToken)
                .andExpect(status().isOk());
        perform(post("/api/v1/deliveries/{id}/reschedule", delivery), driverToken).andExpect(status().isForbidden());
        perform(post("/api/v1/route-plans/{id}/complete", planId), driverToken).andExpect(status().isOk());

        perform(get("/api/v1/dashboard").param("date", "2026-11-05"), operatorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.routes.length()").value(1))
                .andExpect(jsonPath("$.routes[0].stops[0].status").value("FAILED"))
                .andExpect(jsonPath("$.routes[0].stops[0].failureReason").value("REFUSED"));
        perform(get("/api/v1/dashboard"), driverToken).andExpect(status().isForbidden());
    }

    @Test
    void shouldTellTheOfficeAndTheDriverWhichStopsAreLate() throws Exception {
        String delivered = createDelivery();
        String open = createDelivery();
        String planId = planIdOf(createPlanOn("2020-01-10", driverId, vehicleId, delivered, open)
                .andExpect(jsonPath("$.stops[0].late").value(true)));
        String future = planIdOf(createPlanOn("2099-01-10", otherDriverId, otherVehicleId, createDelivery())
                .andExpect(jsonPath("$.stops[0].late").value(false)));
        perform(post("/api/v1/route-plans/{id}/start", planId), driverToken)
                .andExpect(jsonPath("$.stops[1].late").value(true));
        deliver(delivered);

        for (String token : new String[]{operatorToken, driverToken}) {
            perform(get("/api/v1/route-plans/{id}", planId), token)
                    .andExpect(jsonPath("$.stops[0].late").value(false))
                    .andExpect(jsonPath("$.stops[1].late").value(true));
        }
        perform(get("/api/v1/route-plans"), driverToken)
                .andExpect(jsonPath("$.content[0].stops[1].late").value(true));
        perform(get("/api/v1/dashboard").param("date", "2020-01-10"), operatorToken)
                .andExpect(jsonPath("$.routes[0].stops[0].late").value(false))
                .andExpect(jsonPath("$.routes[0].stops[1].late").value(true));
        perform(get("/api/v1/route-plans/{id}", future), operatorToken)
                .andExpect(jsonPath("$.stops[0].late").value(false));
    }

    @Test
    void shouldNotCallACancelledPlanLateWhenItsDeliveryIsInAnotherOne() throws Exception {
        String delivery = createDelivery();
        String cancelled = planIdOf(createPlanOn("2020-01-10", driverId, vehicleId, delivery));
        perform(post("/api/v1/route-plans/{id}/cancel", cancelled), operatorToken)
                .andExpect(jsonPath("$.stops[0].late").value(false));
        String replanned = planIdOf(createPlanOn("2020-01-11", driverId, vehicleId, delivery));

        perform(get("/api/v1/route-plans"), operatorToken)
                .andExpect(jsonPath("$.content[?(@.id == '%s')].stops[0].late".formatted(cancelled)).value(false))
                .andExpect(jsonPath("$.content[?(@.id == '%s')].stops[0].late".formatted(replanned)).value(true));
    }

    @Test
    void shouldListThePlanDeliveriesInStopOrder() throws Exception {
        String first = createDelivery();
        String second = createDelivery();
        String planId = planIdOf(createPlan(driverId, second, first));

        perform(get("/api/v1/route-plans/{id}/deliveries", planId), driverToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(second))
                .andExpect(jsonPath("$[1].id").value(first));
        perform(get("/api/v1/route-plans/{id}/deliveries", planId), otherDriverToken)
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldDrawThePathFromTheDepotAndHideItFromOtherDrivers() throws Exception {
        String delivery = createDeliveryAt("-19.93", "HIGH");

        perform(post("/api/v1/route-plans/paths")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryIds\":[\"%s\"]}".formatted(delivery)), operatorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.points.length()").value(2))
                .andExpect(jsonPath("$.points[1][0]").value(-19.93))
                .andExpect(jsonPath("$.approximate").value(true));

        String planId = planIdOf(createPlan(driverId, delivery));
        perform(get("/api/v1/route-plans/{id}/path", planId), driverToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.points.length()").value(2));
        perform(get("/api/v1/route-plans/{id}/path", planId), otherDriverToken).andExpect(status().isNotFound());
    }

    private ResultActions suggest(String... deliveryIds) throws Exception {
        String idList = deliveryIds.length == 0 ? "[]" : "[\"" + String.join("\",\"", deliveryIds) + "\"]";
        return perform(post("/api/v1/route-plans/route-suggestions")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryIds\":%s}".formatted(idList)), operatorToken);
    }

    private String createDeliveryAt(String latitude, String priority) throws Exception {
        String response = perform(post("/api/v1/deliveries")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                          "description": "Delivery at %1$s",
                          "deliveryAddress": "Dropoff at %1$s",
                          "deliveryLatitude": %1$s,
                          "deliveryLongitude": -44.01,
                          "priority": "%2$s",
                          "weightKg": 100
                        }
                        """.formatted(latitude, priority)), operatorToken)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private String planIdOf(ResultActions created) throws Exception {
        String response = created.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    private ResultActions advance(String deliveryId, String token) throws Exception {
        return perform(patch("/api/v1/deliveries/{id}/status", deliveryId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"IN_TRANSIT\"}"), token);
    }

    /** Cada motorista usa o próprio veículo, já que nenhum dos dois pode ter dois planos abertos no mesmo dia. */
    private ResultActions createPlan(String planDriverId, String... deliveryIds) throws Exception {
        return createPlanWith(planDriverId, planDriverId.equals(otherDriverId) ? otherVehicleId : vehicleId, deliveryIds);
    }

    private ResultActions createPlanWith(String planDriverId, String planVehicleId, String... deliveryIds)
            throws Exception {
        return createPlanOn("2026-11-05", planDriverId, planVehicleId, deliveryIds);
    }

    private ResultActions createPlanOn(String date, String planDriverId, String planVehicleId, String... deliveryIds)
            throws Exception {
        String ids = String.join("\",\"", deliveryIds);
        String idList = deliveryIds.length == 0 ? "[]" : "[\"" + ids + "\"]";
        return perform(post("/api/v1/route-plans")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"driverId\":\"%s\",\"vehicleId\":\"%s\",\"plannedDate\":\"%s\",\"deliveryIds\":%s}"
                        .formatted(planDriverId, planVehicleId, date, idList)), operatorToken);
    }

    private String createUser(String email, Role role) {
        userService.create(new CreateUserCommand(email, PASSWORD, role));
        return email;
    }

    private String userId(String email) {
        return jdbcTemplate.queryForObject("SELECT id FROM users WHERE email = ?", UUID.class, email).toString();
    }

    private String tokenFor(String email) throws Exception {
        String response = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, PASSWORD)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.accessToken");
    }

    private MockHttpServletRequestBuilder driverRequest(String userId, String license) {
        return post("/api/v1/drivers")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"userId\":\"%s\",\"name\":\"Ana Souza\",\"licenseNumber\":\"%s\"}".formatted(userId, license));
    }

    private MockHttpServletRequestBuilder vehicleRequest(String plate) {
        return post("/api/v1/vehicles")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"plate\":\"%s\",\"model\":\"Fiat Fiorino\",\"capacityKg\":250}".formatted(plate));
    }

    private String createDriver(String userId, String license) throws Exception {
        String response = perform(driverRequest(userId, license), operatorToken)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private String createVehicle(String plate) throws Exception {
        String response = perform(vehicleRequest(plate), operatorToken)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private String createDelivery() throws Exception {
        String response = perform(post("/api/v1/deliveries")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {
                          "description": "Medical supplies",
                          "deliveryAddress": "2 Delivery Avenue, Belo Horizonte",
                          "deliveryLatitude": -19.920000,
                          "deliveryLongitude": -43.922000,
                          "priority": "HIGH",
                          "weightKg": 100
                        }
                        """), operatorToken)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }
}
