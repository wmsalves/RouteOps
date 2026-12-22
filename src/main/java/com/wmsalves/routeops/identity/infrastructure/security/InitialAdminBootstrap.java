package com.wmsalves.routeops.identity.infrastructure.security;

import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException;
import com.wmsalves.routeops.identity.domain.model.Role;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/** Resolve o primeiro acesso: criar usuários exige um ADMIN, e sem isto nenhum existiria. */
@Component
// Antes dos dados do perfil dev: eles criam usuários, e com algum usuário o administrador não seria criado.
@Order(0)
class InitialAdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(InitialAdminBootstrap.class);

    private final UserService userService;
    private final SecurityProperties properties;

    InitialAdminBootstrap(UserService userService, SecurityProperties properties) {
        this.userService = userService;
        this.properties = properties;
    }

    @Override
    public void run(ApplicationArguments args) {
        String email = properties.admin().email();
        String password = properties.admin().password();
        if (!StringUtils.hasText(email) && !StringUtils.hasText(password)) {
            return;
        }
        if (!StringUtils.hasText(email) || !StringUtils.hasText(password)) {
            throw new IllegalStateException("ADMIN_EMAIL and ADMIN_PASSWORD must be set together");
        }
        if (userService.hasAnyUser()) {
            return;
        }
        try {
            userService.create(new CreateUserCommand(email, password, Role.ADMIN));
            log.info("Created the initial administrator");
        } catch (EmailAlreadyInUseException exception) {
            log.info("The initial administrator was already created by another instance");
        }
    }
}
