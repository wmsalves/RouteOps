package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.fleet.application.VehicleService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

/** Preenche um banco de desenvolvimento vazio com o cenário de demonstração do dia. */
@Component
@Profile("dev")
class DevDataSeeder implements ApplicationRunner {

    /** Pública de propósito, como as demais credenciais do perfil dev. */
    private static final String PASSWORD = "routeops-dev-password";
    private static final Logger log = LoggerFactory.getLogger(DevDataSeeder.class);

    private final VehicleService vehicleService;
    private final DemoScenario scenario;

    DevDataSeeder(VehicleService vehicleService, DemoScenario scenario) {
        this.vehicleService = vehicleService;
        this.scenario = scenario;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (vehicleService.list(PageRequest.of(0, 1)).isEmpty()) {
            scenario.create(() -> PASSWORD);
            log.info("Created the demonstration data; sign in as {} or {}",
                    DemoScenario.OPERATOR_EMAIL, DemoScenario.DRIVER_EMAIL);
        }
    }
}
