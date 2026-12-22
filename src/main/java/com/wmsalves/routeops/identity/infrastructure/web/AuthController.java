package com.wmsalves.routeops.identity.infrastructure.web;

import com.wmsalves.routeops.identity.application.AuthenticationService;
import com.wmsalves.routeops.identity.application.SessionService;
import com.wmsalves.routeops.identity.application.SessionTokens;
import com.wmsalves.routeops.identity.domain.exception.SessionEndedException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "Open, renew, and end sessions")
public class AuthController {

    private final AuthenticationService service;
    private final SessionService sessions;
    private final SessionCookie cookie;

    AuthController(AuthenticationService service, SessionService sessions, SessionCookie cookie) {
        this.service = service;
        this.sessions = sessions;
        this.cookie = cookie;
    }

    @PostMapping("/login")
    @SecurityRequirements
    @Operation(summary = "Exchange email and password for an access token and a renewal cookie")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Session opened"),
            @ApiResponse(responseCode = "400", description = "Invalid request"),
            @ApiResponse(responseCode = "401", description = "Incorrect email or password"),
            @ApiResponse(responseCode = "429", description = "Too many failed attempts")
    })
    TokenResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest servletRequest,
                        @Parameter(hidden = true) @CookieValue(name = SessionCookie.NAME, required = false) String token,
                        HttpServletResponse response) {
        return answer(service.login(request.email(), request.password(), servletRequest.getRemoteAddr(), token), response);
    }

    @PostMapping("/refresh")
    @SecurityRequirements
    @Operation(summary = "Get a new access token with the renewal cookie, which is replaced")
    @ApiResponse(responseCode = "200", description = "Session renewed")
    @ApiResponse(responseCode = "401", description = "The session has ended")
    TokenResponse refresh(
            @Parameter(hidden = true) @CookieValue(name = SessionCookie.NAME, required = false) String token,
            HttpServletResponse response) {
        try {
            return answer(sessions.renew(token), response);
        } catch (SessionEndedException exception) {
            response.addHeader(HttpHeaders.SET_COOKIE, cookie.removed());
            throw exception;
        }
    }

    @PostMapping("/logout")
    @SecurityRequirements
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "End the session of the renewal cookie")
    void logout(@Parameter(hidden = true) @CookieValue(name = SessionCookie.NAME, required = false) String token,
                HttpServletResponse response) {
        sessions.end(token);
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.removed());
    }

    @PostMapping("/logout-others")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "End your sessions on other devices; their access tokens last until they expire")
    void logoutOthers(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt) {
        sessions.endOthers(UUID.fromString(jwt.getSubject()), sessionOf(jwt));
    }

    static UUID sessionOf(Jwt jwt) {
        String id = jwt.getClaimAsString("sid");
        return id == null ? null : UUID.fromString(id);
    }

    private TokenResponse answer(SessionTokens tokens, HttpServletResponse response) {
        if (tokens.renewalToken() != null) {
            response.addHeader(HttpHeaders.SET_COOKIE, cookie.holding(tokens));
        }
        return TokenResponse.from(tokens.access());
    }
}
