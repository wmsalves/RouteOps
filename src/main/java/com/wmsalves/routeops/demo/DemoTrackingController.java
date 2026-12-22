package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.tracking.application.TrackingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Mostra ao visitante o lado de quem espera uma entrega. Fora do perfil demo este endereço não existe. */
@RestController
@RequestMapping("/api/v1/demo/tracking")
@Profile("demo")
@Tag(name = "Demo", description = "Public demonstration")
class DemoTrackingController {

    private final DemoEnvironment environment;
    private final DemoScenario scenario;
    private final TrackingService trackingService;

    DemoTrackingController(DemoEnvironment environment, DemoScenario scenario, TrackingService trackingService) {
        this.environment = environment;
        this.scenario = scenario;
        this.trackingService = trackingService;
    }

    @PostMapping
    @SecurityRequirements
    @Operation(summary = "Get the tracking code of a delivery that is still on its way")
    DemoTracking track() {
        environment.refresh();
        return new DemoTracking(trackingService.linkFor(scenario.deliveryToTrack()));
    }

    record DemoTracking(String code) {
    }
}
