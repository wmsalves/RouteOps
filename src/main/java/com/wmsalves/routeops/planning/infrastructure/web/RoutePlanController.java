package com.wmsalves.routeops.planning.infrastructure.web;

import com.wmsalves.routeops.deliveries.infrastructure.web.DeliveryResponse;
import com.wmsalves.routeops.identity.infrastructure.security.AuthenticatedDriver;
import com.wmsalves.routeops.planning.application.CreateRoutePlanCommand;
import com.wmsalves.routeops.planning.application.RoadNetwork.RoadPath;
import com.wmsalves.routeops.planning.application.RouteEstimate;
import com.wmsalves.routeops.planning.application.RoutePlanService;
import com.wmsalves.routeops.planning.application.RouteSuggestion;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import com.wmsalves.routeops.planning.domain.model.RoutePlanStatus;
import com.wmsalves.routeops.shared.infrastructure.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/route-plans")
@Tag(name = "Route plans", description = "Assign ordered deliveries to a driver and a vehicle")
public class RoutePlanController {

    private final RoutePlanService service;

    public RoutePlanController(RoutePlanService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a route plan and move its deliveries to PLANNED")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Route plan created"),
            @ApiResponse(responseCode = "400", description = "Invalid request"),
            @ApiResponse(responseCode = "404", description = "Driver, vehicle or delivery not found"),
            @ApiResponse(responseCode = "409", description = "Delivery not available, driver or vehicle busy, overload or late arrival")
    })
    RoutePlanResponse create(@Valid @RequestBody CreateRoutePlanRequest request) {
        return respond(service.create(new CreateRoutePlanCommand(request.driverId(),
                request.vehicleId(), request.plannedDate(), request.deliveryIds())));
    }

    @GetMapping
    @Operation(summary = "List route plans; drivers see only their own")
    PageResponse<RoutePlanResponse> list(@RequestParam(defaultValue = "0") int page,
                                         @RequestParam(defaultValue = "20") int size,
                                         @Parameter(hidden = true) Authentication authentication) {
        Page<RoutePlan> plans = service.list(AuthenticatedDriver.userIdOf(authentication),
                PageResponse.newestFirst(page, size));
        Map<UUID, Set<UUID>> late = service.lateDeliveriesOf(plans.getContent());
        return PageResponse.from(plans, plan -> RoutePlanResponse.from(plan, late));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a route plan by ID; drivers can read only their own")
    RoutePlanResponse get(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return respond(service.get(id, AuthenticatedDriver.userIdOf(authentication)));
    }

    @GetMapping("/{id}/deliveries")
    @Operation(summary = "List the deliveries of a route plan in stop order")
    List<DeliveryResponse> deliveries(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return service.deliveriesOf(id, AuthenticatedDriver.userIdOf(authentication)).stream()
                .map(DeliveryResponse::from).toList();
    }

    @GetMapping("/{id}/path")
    @Operation(summary = "Get the path of a route plan along the streets, starting at the depot")
    RoutePathResponse path(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return RoutePathResponse.from(service.pathOf(id, AuthenticatedDriver.userIdOf(authentication)));
    }

    @PostMapping("/paths")
    @Operation(summary = "Get the path of a stop order along the streets without saving anything")
    RoutePathResponse path(@Valid @RequestBody RouteStopsRequest request) {
        return RoutePathResponse.from(service.pathOf(request.deliveryIds()));
    }

    @PostMapping("/estimates")
    @Operation(summary = "Estimate arrivals, distance and load of a stop order without saving anything")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Route estimated"),
            @ApiResponse(responseCode = "400", description = "Invalid request"),
            @ApiResponse(responseCode = "404", description = "Delivery not found")
    })
    RouteEstimate estimate(@Valid @RequestBody RouteStopsRequest request) {
        return service.estimate(request.deliveryIds());
    }

    @PostMapping("/route-suggestions")
    @Operation(summary = "Suggest a stop order without saving anything",
            description = "Serves priorities from high to low and avoids late arrivals, then reduces distance, within each one.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Order suggested"),
            @ApiResponse(responseCode = "400", description = "Invalid request"),
            @ApiResponse(responseCode = "404", description = "Delivery not found")
    })
    RouteSuggestion suggestOrder(@Valid @RequestBody RouteStopsRequest request) {
        return service.suggestOrder(request.deliveryIds());
    }

    @PostMapping("/{id}/start")
    @Operation(summary = "Start a route plan and move its planned deliveries to IN_TRANSIT")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Route plan started"),
            @ApiResponse(responseCode = "404", description = "Route plan not found"),
            @ApiResponse(responseCode = "409", description = "Route plan is not in PLANNED")
    })
    RoutePlanResponse start(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return respond(service.start(id, AuthenticatedDriver.userIdOf(authentication)));
    }

    @PostMapping("/{id}/complete")
    @Operation(summary = "Complete a route plan whose deliveries are all delivered, failed or cancelled")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Route plan completed"),
            @ApiResponse(responseCode = "404", description = "Route plan not found"),
            @ApiResponse(responseCode = "409", description = "Plan not in progress or deliveries still open")
    })
    RoutePlanResponse complete(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return respond(service.complete(id, AuthenticatedDriver.userIdOf(authentication)));
    }

    @PostMapping("/{id}/cancel")
    @Operation(summary = "Cancel a route plan that has not started and release its deliveries to CREATED")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Route plan cancelled"),
            @ApiResponse(responseCode = "404", description = "Route plan not found"),
            @ApiResponse(responseCode = "409", description = "Plan already started or deliveries in transit")
    })
    RoutePlanResponse cancel(@PathVariable UUID id) {
        return respond(service.cancel(id));
    }

    private RoutePlanResponse respond(RoutePlan plan) {
        return RoutePlanResponse.from(plan, service.lateDeliveriesOf(List.of(plan)));
    }

    public record CreateRoutePlanRequest(
            @NotNull UUID driverId,
            @NotNull UUID vehicleId,
            @NotNull LocalDate plannedDate,
            @NotEmpty @Size(max = 50) List<@NotNull UUID> deliveryIds
    ) {
    }

    public record RouteStopsRequest(@NotEmpty @Size(max = 50) List<@NotNull UUID> deliveryIds) {
    }

    /** Pares de latitude e longitude; aproximado quando são linhas retas entre as paradas. */
    public record RoutePathResponse(List<double[]> points, boolean approximate) {

        static RoutePathResponse from(RoadPath path) {
            return new RoutePathResponse(path.points().stream()
                    .map(point -> new double[]{point.latitude(), point.longitude()}).toList(), path.approximate());
        }
    }

    public record StopResponse(UUID deliveryId, LocalTime plannedArrival, boolean late) {
    }

    public record RoutePlanResponse(UUID id, UUID driverId, UUID vehicleId, LocalDate plannedDate,
                                    List<UUID> deliveryIds, List<StopResponse> stops, Double distanceKm,
                                    RoutePlanStatus status, Instant createdAt, Instant updatedAt, Long version) {

        static RoutePlanResponse from(RoutePlan plan, Map<UUID, Set<UUID>> lateDeliveries) {
            Set<UUID> late = lateDeliveries.getOrDefault(plan.getId(), Set.of());
            return new RoutePlanResponse(plan.getId(), plan.getDriverId(), plan.getVehicleId(),
                    plan.getPlannedDate(), plan.getDeliveryIds(),
                    plan.getStops().stream().map(stop -> new StopResponse(stop.deliveryId(), stop.plannedArrival(),
                            late.contains(stop.deliveryId()))).toList(),
                    plan.getDistanceKm(), plan.getStatus(), plan.getCreatedAt(), plan.getUpdatedAt(), plan.getVersion());
        }
    }
}
