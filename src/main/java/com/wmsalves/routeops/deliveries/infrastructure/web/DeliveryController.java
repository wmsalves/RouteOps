package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryFilter;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import com.wmsalves.routeops.deliveries.domain.model.ProofOfDelivery;
import com.wmsalves.routeops.identity.infrastructure.security.AuthenticatedDriver;
import com.wmsalves.routeops.shared.infrastructure.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/deliveries")
@Tag(name = "Deliveries", description = "Manage delivery records and their lifecycle")
public class DeliveryController {

    private final DeliveryService service;

    public DeliveryController(DeliveryService service) {
        this.service = service;
    }

    @PostMapping
    @Operation(summary = "Create a delivery")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Delivery created"),
            @ApiResponse(responseCode = "400", description = "Invalid request", content = @Content(schema = @Schema(implementation = org.springframework.http.ProblemDetail.class)))
    })
    ResponseEntity<DeliveryResponse> create(@Valid @RequestBody CreateDeliveryRequest request) {
        DeliveryResponse response = DeliveryResponse.from(service.create(request.toCommand()));
        URI location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")
                .buildAndExpand(response.id()).toUri();
        return ResponseEntity.created(location).body(response);
    }

    @GetMapping
    @Operation(summary = "List deliveries, optionally filtered by status and priority")
    PageResponse<DeliveryResponse> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) DeliveryStatus status,
            @RequestParam(required = false) DeliveryPriority priority,
            @Parameter(hidden = true) Authentication authentication) {
        DeliveryFilter filter = new DeliveryFilter(status, priority);
        return PageResponse.from(service.list(filter, PageResponse.newestFirst(page, size), access(authentication)),
                DeliveryResponse::from);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a delivery by ID")
    @ApiResponse(responseCode = "404", description = "Delivery not found", content = @Content(schema = @Schema(implementation = org.springframework.http.ProblemDetail.class)))
    DeliveryResponse get(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return DeliveryResponse.from(service.get(id, access(authentication)));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Replace the details of a delivery that is not in a route plan yet")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Delivery updated"),
            @ApiResponse(responseCode = "400", description = "Invalid request"),
            @ApiResponse(responseCode = "404", description = "Delivery not found"),
            @ApiResponse(responseCode = "409", description = "Stale version or delivery no longer editable")
    })
    DeliveryResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateDeliveryRequest request) {
        return DeliveryResponse.from(service.update(id, request.toCommand()));
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Put a planned delivery in transit")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Status changed"),
            @ApiResponse(responseCode = "404", description = "Delivery not found"),
            @ApiResponse(responseCode = "409", description = "Invalid status transition, or completing without a proof of delivery")
    })
    DeliveryResponse changeStatus(@PathVariable UUID id,
                                  @Valid @RequestBody UpdateDeliveryStatusRequest request,
                                  @Parameter(hidden = true) Authentication authentication) {
        return DeliveryResponse.from(service.changeStatus(id, request.status(), access(authentication)));
    }

    @PostMapping("/{id}/deliver")
    @Operation(summary = "Complete a delivery with its proof: who received it and, optionally, a signature",
            description = "The signature is an SVG path made only of M and L steps with integer coordinates, in a 300 by 120 box.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Delivery completed"),
            @ApiResponse(responseCode = "400", description = "Missing name or invalid signature"),
            @ApiResponse(responseCode = "404", description = "Delivery not found"),
            @ApiResponse(responseCode = "409", description = "Delivery is not in transit")
    })
    DeliveryResponse deliver(@PathVariable UUID id, @Valid @RequestBody DeliverRequest request,
                             @Parameter(hidden = true) Authentication authentication) {
        return DeliveryResponse.from(
                service.deliver(id, request.receivedBy(), request.signature(), access(authentication)));
    }

    @PostMapping("/{id}/fail")
    @Operation(summary = "Record a delivery attempt that did not succeed")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Failure recorded"),
            @ApiResponse(responseCode = "404", description = "Delivery not found"),
            @ApiResponse(responseCode = "409", description = "Delivery is not in transit")
    })
    DeliveryResponse fail(@PathVariable UUID id, @Valid @RequestBody FailDeliveryRequest request,
                          @Parameter(hidden = true) Authentication authentication) {
        return DeliveryResponse.from(service.fail(id, request.reason(), access(authentication)));
    }

    @PostMapping("/{id}/reschedule")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a new attempt for a failed delivery, keeping the failed one as history")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "New delivery created"),
            @ApiResponse(responseCode = "404", description = "Delivery not found"),
            @ApiResponse(responseCode = "409", description = "Delivery did not fail or was already rescheduled")
    })
    DeliveryResponse reschedule(@PathVariable UUID id) {
        return DeliveryResponse.from(service.reschedule(id));
    }

    @PostMapping("/{id}/cancel")
    @Operation(summary = "Cancel a delivery")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Delivery cancelled"),
            @ApiResponse(responseCode = "404", description = "Delivery not found"),
            @ApiResponse(responseCode = "409", description = "Delivery can no longer be cancelled")
    })
    DeliveryResponse cancel(@PathVariable UUID id) {
        return DeliveryResponse.from(service.cancel(id));
    }

    private static DeliveryAccess access(Authentication authentication) {
        return AuthenticatedDriver.userIdOf(authentication)
                .map(DeliveryAccess::restrictedTo)
                .orElseGet(DeliveryAccess::unrestricted);
    }

    public record DeliverRequest(
            @NotBlank @Size(max = ProofOfDelivery.MAX_NAME_LENGTH) String receivedBy,
            @Size(max = ProofOfDelivery.MAX_SIGNATURE_LENGTH) String signature) {
    }

    public record FailDeliveryRequest(@NotNull FailureReason reason) {
    }
}
