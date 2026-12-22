package com.wmsalves.routeops.fleet.infrastructure.web;

import com.wmsalves.routeops.fleet.application.VehicleService;
import com.wmsalves.routeops.fleet.domain.model.Vehicle;
import com.wmsalves.routeops.shared.infrastructure.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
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
@RequestMapping("/api/v1/vehicles")
@Tag(name = "Vehicles", description = "Manage the vehicle fleet")
public class VehicleController {

    private final VehicleService service;

    public VehicleController(VehicleService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Register a vehicle")
    VehicleResponse create(@Valid @RequestBody CreateVehicleRequest request) {
        return VehicleResponse.from(service.create(request.plate(), request.model(), request.capacityKg()));
    }

    @GetMapping
    @Operation(summary = "List vehicles")
    PageResponse<VehicleResponse> list(@RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "20") int size) {
        return PageResponse.from(service.list(PageResponse.newestFirst(page, size)), VehicleResponse::from);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a vehicle by ID")
    VehicleResponse get(@PathVariable UUID id) {
        return VehicleResponse.from(service.get(id));
    }

    public record CreateVehicleRequest(
            @NotBlank @Size(max = 10) String plate,
            @NotBlank @Size(max = 100) String model,
            @NotNull @Positive @Max(50_000) Integer capacityKg
    ) {
    }

    public record VehicleResponse(UUID id, String plate, String model, int capacityKg, Instant createdAt) {

        static VehicleResponse from(Vehicle vehicle) {
            return new VehicleResponse(vehicle.getId(), vehicle.getPlate(), vehicle.getModel(),
                    vehicle.getCapacityKg(), vehicle.getCreatedAt());
        }
    }
}
