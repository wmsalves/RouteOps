package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.identity.application.TokenIssuer;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.infrastructure.web.TokenResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Entrada sem senha. Fora do perfil demo este endereço não existe. */
@RestController
@RequestMapping("/api/v1/demo/sessions")
@Profile("demo")
@Tag(name = "Demo", description = "Public demonstration")
class DemoSessionController {

    private final DemoEnvironment environment;
    private final UserService userService;
    private final TokenIssuer tokenIssuer;

    DemoSessionController(DemoEnvironment environment, UserService userService, TokenIssuer tokenIssuer) {
        this.environment = environment;
        this.userService = userService;
        this.tokenIssuer = tokenIssuer;
    }

    @PostMapping
    @SecurityRequirements
    @Operation(summary = "Sign in to the demonstration as an operator or a driver")
    TokenResponse signIn(@Valid @RequestBody DemoSessionRequest request) {
        // Quem chega depois de uma pausa encontra os dados de hoje, sem esperar a próxima verificação.
        environment.refresh();
        String email = request.role().email;
        return userService.findByEmail(email)
                // Sem renovação: o cookie é do navegador inteiro, e quem abre um papel em cada aba os misturaria.
                .map(user -> tokenIssuer.issue(user, null))
                .map(TokenResponse::from)
                .orElseThrow(() -> new IllegalStateException("The demo user %s does not exist".formatted(email)));
    }

    record DemoSessionRequest(@NotNull DemoRole role) {
    }

    /** Lista própria, em vez de Role, para o administrador não ser nem um valor possível. */
    enum DemoRole {
        OPERATOR(DemoScenario.OPERATOR_EMAIL),
        DRIVER(DemoScenario.DRIVER_EMAIL);

        private final String email;

        DemoRole(String email) {
            this.email = email;
        }
    }
}
