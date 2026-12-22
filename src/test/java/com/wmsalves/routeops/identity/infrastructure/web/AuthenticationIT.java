package com.wmsalves.routeops.identity.infrastructure.web;

import com.jayway.jsonpath.JsonPath;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class AuthenticationIT {

    private static final String JWT_SECRET = "integration-test-secret-with-at-least-32-chars";
    private static final String ISSUER = "https://routeops.test";
    private static final String PASSWORD = "correct-horse-battery";

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("routeops.security.jwt.secret", () -> JWT_SECRET);
        registry.add("routeops.security.jwt.issuer", () -> ISSUER);
    }

    @Autowired
    MockMvc mockMvc;

    @Autowired
    JdbcTemplate jdbcTemplate;

    @Autowired
    UserService userService;

    @Autowired
    JwtEncoder jwtEncoder;

    private String adminToken;
    private String operatorToken;
    private String driverToken;

    @BeforeEach
    void createUsers() throws Exception {
        jdbcTemplate.update("DELETE FROM users");
        adminToken = tokenFor("admin@example.com", Role.ADMIN);
        operatorToken = tokenFor("operator@example.com", Role.OPERATOR);
        driverToken = tokenFor("driver@example.com", Role.DRIVER);
    }

    @Test
    void offersNoPasswordlessSignInOutsideTheDemo() throws Exception {
        mockMvc.perform(get("/api/v1/demo")).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
        mockMvc.perform(post("/api/v1/demo/sessions")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"OPERATOR\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldIssueBearerTokenOnLogin() throws Exception {
        mockMvc.perform(login("admin@example.com", PASSWORD))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(600));
    }

    @Test
    void shouldAnswerWrongPasswordAndUnknownEmailIdentically() throws Exception {
        mockMvc.perform(login("admin@example.com", "wrong-password-value"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.title").value("Invalid credentials"))
                .andExpect(jsonPath("$.detail").value("Email or password is incorrect"));

        mockMvc.perform(login("nobody@example.com", PASSWORD))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Invalid credentials"))
                .andExpect(jsonPath("$.detail").value("Email or password is incorrect"));
    }

    @Test
    void shouldRequireTokenOnProtectedEndpoints() throws Exception {
        mockMvc.perform(get("/api/v1/deliveries"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"))
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.title").value("Authentication required"));
    }

    @Test
    void shouldRejectMalformedExpiredAndForeignTokens() throws Exception {
        assertUnauthorized("not-a-token");
        assertUnauthorized(sign(jwtEncoder, ISSUER, Instant.now().minus(Duration.ofHours(1))));
        assertUnauthorized(sign(jwtEncoder, "https://someone-else.test", Instant.now().plus(Duration.ofHours(1))));

        JwtEncoder foreignEncoder = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(
                "a-different-secret-with-at-least-32-chars".getBytes(StandardCharsets.UTF_8), "HmacSHA256")));
        assertUnauthorized(sign(foreignEncoder, ISSUER, Instant.now().plus(Duration.ofHours(1))));
    }

    @Test
    void shouldKeepPublicEndpointsOpen() throws Exception {
        mockMvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"));
    }

    @Test
    void shouldNotLetDriversManageDeliveries() throws Exception {
        String id = createDelivery(operatorToken);

        mockMvc.perform(post("/api/v1/deliveries/{id}/cancel", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer(driverToken)))
                .andExpect(status().isForbidden())
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.title").value("Access denied"));
        mockMvc.perform(post("/api/v1/deliveries")
                        .header(HttpHeaders.AUTHORIZATION, bearer(driverToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deliveryBody()))
                .andExpect(status().isForbidden());
    }

    @Test
    void shouldLetOnlyAdminsCreateUsers() throws Exception {
        mockMvc.perform(createUser(operatorToken, "new@example.com", PASSWORD))
                .andExpect(status().isForbidden());
        mockMvc.perform(createUser(driverToken, "new@example.com", PASSWORD))
                .andExpect(status().isForbidden());

        mockMvc.perform(createUser(adminToken, "New@Example.com", PASSWORD))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("new@example.com"))
                .andExpect(jsonPath("$.role").value("DRIVER"))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        mockMvc.perform(login("new@example.com", PASSWORD)).andExpect(status().isOk());
    }

    @Test
    void shouldRejectDuplicateEmailAndWeakPassword() throws Exception {
        mockMvc.perform(createUser(adminToken, "DRIVER@example.com", PASSWORD))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Email already in use"));

        mockMvc.perform(createUser(adminToken, "new@example.com", "short"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Invalid password"));
    }

    @Test
    void shouldBlockLoginAfterRepeatedFailuresEvenWithTheRightPassword() throws Exception {
        for (int attempt = 0; attempt < 5; attempt++) {
            mockMvc.perform(login("limited@example.com", "wrong-password-value")).andExpect(status().isUnauthorized());
        }
        userService.create(new CreateUserCommand("limited@example.com", PASSWORD, Role.DRIVER));

        mockMvc.perform(login("limited@example.com", PASSWORD))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.title").value("Too many login attempts"));
    }

    @Test
    void shouldListUsersFilteredByRoleForAdminsOnly() throws Exception {
        mockMvc.perform(get("/api/v1/users").header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[0].passwordHash").doesNotExist());
        mockMvc.perform(get("/api/v1/users").param("role", "DRIVER").header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].email").value("driver@example.com"))
                .andExpect(jsonPath("$.content[0].active").value(true));
        mockMvc.perform(get("/api/v1/users").header(HttpHeaders.AUTHORIZATION, bearer(operatorToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    void shouldStopADeactivatedUserFromLoggingInUntilReactivated() throws Exception {
        String driverId = idOf("driver@example.com");

        mockMvc.perform(post("/api/v1/users/{id}/deactivate", driverId).header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
        mockMvc.perform(login("driver@example.com", PASSWORD))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Email or password is incorrect"));

        mockMvc.perform(post("/api/v1/users/{id}/activate", driverId).header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isOk());
        mockMvc.perform(login("driver@example.com", PASSWORD)).andExpect(status().isOk());
    }

    @Test
    void shouldNotLetAnAdminDeactivateThemselves() throws Exception {
        mockMvc.perform(post("/api/v1/users/{id}/deactivate", idOf("admin@example.com"))
                        .header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Cannot deactivate yourself"));
        mockMvc.perform(post("/api/v1/users/{id}/deactivate", UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/v1/users/{id}/deactivate", idOf("admin@example.com"))
                        .header(HttpHeaders.AUTHORIZATION, bearer(operatorToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    void shouldLetAnAdminResetAPassword() throws Exception {
        String newPassword = "a-brand-new-password";

        mockMvc.perform(put("/api/v1/users/{id}/password", idOf("driver@example.com"))
                        .header(HttpHeaders.AUTHORIZATION, bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"%s\"}".formatted(newPassword)))
                .andExpect(status().isOk());

        mockMvc.perform(login("driver@example.com", PASSWORD)).andExpect(status().isUnauthorized());
        mockMvc.perform(login("driver@example.com", newPassword)).andExpect(status().isOk());
    }

    @Test
    void shouldLetAnyUserChangeTheirOwnPasswordKnowingTheCurrentOne() throws Exception {
        String newPassword = "a-brand-new-password";

        mockMvc.perform(changeOwnPassword(driverToken, "wrong-password-value", newPassword))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Wrong current password"));
        mockMvc.perform(changeOwnPassword(driverToken, PASSWORD, "short"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Invalid password"));

        mockMvc.perform(changeOwnPassword(driverToken, PASSWORD, newPassword)).andExpect(status().isOk());
        mockMvc.perform(login("driver@example.com", newPassword)).andExpect(status().isOk());
    }

    @Test
    void shouldRenewWithACookieThatScriptsCannotReadAndRefuseACopy() throws Exception {
        MockHttpServletResponse opened = mockMvc.perform(login("driver@example.com", PASSWORD))
                .andReturn().getResponse();
        assertThat(opened.getHeader(HttpHeaders.SET_COOKIE))
                .contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/v1/auth", "Max-Age=604800");
        Cookie first = sessionCookie(opened);

        MockHttpServletResponse renewed = mockMvc.perform(post("/api/v1/auth/refresh").cookie(first))
                .andExpect(status().isOk()).andReturn().getResponse();
        Cookie second = sessionCookie(renewed);
        assertThat(second.getValue()).isNotEqualTo(first.getValue());
        mockMvc.perform(get("/api/v1/deliveries").header(HttpHeaders.AUTHORIZATION,
                        bearer(JsonPath.read(renewed.getContentAsString(), "$.accessToken"))))
                .andExpect(status().isOk());
        assertThat(jdbcTemplate.queryForList("SELECT token_hash FROM user_sessions", String.class))
                .noneMatch(second.getValue()::contains);

        // Passa da tolerância para duas abas: agora o código antigo só pode ser uma cópia.
        jdbcTemplate.update("UPDATE user_sessions SET renewed_at = renewed_at - INTERVAL '1 minute'");
        assertSessionEnded(first);
        assertSessionEnded(second);
    }

    @Test
    void shouldEndTheSessionOnLogout() throws Exception {
        Cookie session = openSession("driver@example.com");
        Cookie other = openSession("driver@example.com");

        mockMvc.perform(post("/api/v1/auth/logout").cookie(session))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

        assertSessionEnded(session);
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(other)).andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/auth/logout")).andExpect(status().isNoContent());
        mockMvc.perform(post("/api/v1/auth/refresh")).andExpect(status().isUnauthorized());
    }

    @Test
    void shouldEndTheOtherSessionsOnRequestAndOnAPasswordChange() throws Exception {
        Cookie phone = openSession("driver@example.com");
        MockHttpServletResponse here = mockMvc.perform(login("driver@example.com", PASSWORD)).andReturn().getResponse();
        String token = JsonPath.read(here.getContentAsString(), "$.accessToken");

        mockMvc.perform(post("/api/v1/auth/logout-others")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/logout-others").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isNoContent());
        assertSessionEnded(phone);

        phone = openSession("driver@example.com");
        mockMvc.perform(changeOwnPassword(token, PASSWORD, "a-brand-new-password")).andExpect(status().isOk());
        assertSessionEnded(phone);
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(sessionCookie(here))).andExpect(status().isOk());
    }

    @Test
    void shouldEndEverySessionWhenAnAdminDeactivatesOrResetsThePassword() throws Exception {
        String driverId = idOf("driver@example.com");
        Cookie session = openSession("driver@example.com");
        mockMvc.perform(put("/api/v1/users/{id}/password", driverId)
                        .header(HttpHeaders.AUTHORIZATION, bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"%s\"}".formatted(PASSWORD)))
                .andExpect(status().isOk());
        assertSessionEnded(session);

        session = openSession("driver@example.com");
        mockMvc.perform(post("/api/v1/users/{id}/deactivate", driverId).header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/users/{id}/activate", driverId).header(HttpHeaders.AUTHORIZATION, bearer(adminToken)))
                .andExpect(status().isOk());
        assertSessionEnded(session);
    }

    private Cookie openSession(String email) throws Exception {
        return sessionCookie(mockMvc.perform(login(email, PASSWORD)).andExpect(status().isOk()).andReturn().getResponse());
    }

    private static Cookie sessionCookie(MockHttpServletResponse response) {
        String header = response.getHeader(HttpHeaders.SET_COOKIE);
        return new Cookie("routeops_session", header.substring(header.indexOf('=') + 1, header.indexOf(';')));
    }

    private void assertSessionEnded(Cookie session) throws Exception {
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(session))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Session ended"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
    }

    private String idOf(String email) {
        return jdbcTemplate.queryForObject("SELECT id FROM users WHERE email = ?", UUID.class, email).toString();
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder changeOwnPassword(
            String token, String currentPassword, String newPassword) {
        return put("/api/v1/users/me/password")
                .header(HttpHeaders.AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"%s\",\"newPassword\":\"%s\"}".formatted(currentPassword, newPassword));
    }

    private void assertUnauthorized(String token) throws Exception {
        mockMvc.perform(get("/api/v1/deliveries").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Authentication required"));
    }

    private String sign(JwtEncoder encoder, String issuer, Instant expiresAt) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .subject(UUID.randomUUID().toString())
                .issuedAt(expiresAt.minus(Duration.ofHours(2)))
                .expiresAt(expiresAt)
                .claim("role", "ADMIN")
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    private String tokenFor(String email, Role role) throws Exception {
        userService.create(new CreateUserCommand(email, PASSWORD, role));
        String response = mockMvc.perform(login(email, PASSWORD))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.accessToken");
    }

    private String createDelivery(String token) throws Exception {
        String response = mockMvc.perform(post("/api/v1/deliveries")
                        .header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(deliveryBody()))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder login(
            String email, String password) {
        return post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, password));
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder createUser(
            String token, String email, String password) {
        return post("/api/v1/users")
                .header(HttpHeaders.AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"%s\",\"password\":\"%s\",\"role\":\"DRIVER\"}".formatted(email, password));
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private static String deliveryBody() {
        return """
                {
                  "description": "Medical supplies",
                  "deliveryAddress": "2 Delivery Avenue, Rio de Janeiro",
                  "deliveryLatitude": -22.906847,
                  "deliveryLongitude": -43.172897,
                  "priority": "HIGH",
                  "weightKg": 100
                }
                """;
    }
}
