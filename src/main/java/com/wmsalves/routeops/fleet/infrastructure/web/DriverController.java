package com.wmsalves.routeops.fleet.infrastructure.web;

import com.wmsalves.routeops.fleet.application.DriverService;
import com.wmsalves.routeops.fleet.domain.model.Driver;
import com.wmsalves.routeops.shared.infrastructure.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/drivers")
@Tag(name = "Drivers", description = "Manage drivers, each linked to a user with the DRIVER role")
public class DriverController {

    private final DriverService service;

    public DriverController(DriverService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Register a driver")
    DriverResponse create(@Valid @RequestBody CreateDriverRequest request) {
        return DriverResponse.from(service.create(request.userId(), request.name(), request.licenseNumber()));
    }

    @GetMapping
    @Operation(summary = "List drivers")
    PageResponse<DriverResponse> list(@RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return PageResponse.from(service.list(PageResponse.newestFirst(page, size)), DriverResponse::from);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a driver by ID")
    DriverResponse get(@PathVariable UUID id) {
        return DriverResponse.from(service.get(id));
    }

    public record CreateDriverRequest(
            @NotNull UUID userId,
            @NotBlank @Size(max = 255) String name,
            @NotBlank @Size(max = 30) String licenseNumber
    ) {
    }

    public record DriverResponse(UUID id, UUID userId, String name, String licenseNumber, Instant createdAt) {

        static DriverResponse from(Driver driver) {
            return new DriverResponse(driver.getId(), driver.getUserId(), driver.getName(),
                    driver.getLicenseNumber(), driver.getCreatedAt());
        }
    }
}
