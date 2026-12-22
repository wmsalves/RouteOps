package com.wmsalves.routeops.demo;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Existe em todos os perfis: o mesmo console serve a demonstração e uma instalação comum. */
@RestController
@RequestMapping("/api/v1/demo")
@Tag(name = "Demo", description = "Public demonstration")
class DemoStatusController {

    private final boolean enabled;

    DemoStatusController(Environment environment) {
        this.enabled = environment.acceptsProfiles(Profiles.of("demo"));
    }

    @GetMapping
    @SecurityRequirements
    @Operation(summary = "Tell whether this is the public demonstration")
    DemoStatus status() {
        return new DemoStatus(enabled);
    }

    record DemoStatus(boolean enabled) {
    }
}
