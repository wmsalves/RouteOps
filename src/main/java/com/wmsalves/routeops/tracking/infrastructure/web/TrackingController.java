package com.wmsalves.routeops.tracking.infrastructure.web;

import com.wmsalves.routeops.tracking.application.TrackingService;
import com.wmsalves.routeops.tracking.application.TrackingView;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Tracking", description = "Public link for the recipient to follow a delivery")
class TrackingController {

    private final TrackingService service;

    TrackingController(TrackingService service) {
        this.service = service;
    }

    @PostMapping("/deliveries/{id}/tracking-link")
    @Operation(summary = "Get the tracking code of a delivery, creating it on the first request")
    @ApiResponse(responseCode = "200", description = "Code of the public link")
    @ApiResponse(responseCode = "404", description = "Delivery not found")
    TrackingLink link(@PathVariable UUID id) {
        return new TrackingLink(service.linkFor(id));
    }

    @GetMapping("/tracking/{code}")
    @SecurityRequirements
    @Operation(summary = "Follow a delivery without signing in",
            description = "Shows no address, driver, recipient, or other deliveries. Expires 7 days after the delivery ends.")
    @ApiResponse(responseCode = "200", description = "Situation and expected time")
    @ApiResponse(responseCode = "404", description = "Unknown or expired code")
    TrackingView track(@PathVariable String code) {
        return service.track(code);
    }

    record TrackingLink(String code) {
    }
}
