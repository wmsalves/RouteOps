package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.wmsalves.routeops.deliveries.application.DeliveryFilter;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/deliveries")
@Tag(name = "Deliveries", description = "Manage delivery records and their lifecycle")
public class DeliveryController {

    private static final int MAX_PAGE_SIZE = 100;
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
            @RequestParam(required = false) DeliveryPriority priority) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        PageRequest pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"));
        DeliveryFilter filter = new DeliveryFilter(status, priority);
        return PageResponse.from(service.list(filter, pageable), DeliveryResponse::from);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a delivery by ID")
    @ApiResponse(responseCode = "404", description = "Delivery not found", content = @Content(schema = @Schema(implementation = org.springframework.http.ProblemDetail.class)))
    DeliveryResponse get(@PathVariable UUID id) {
        return DeliveryResponse.from(service.get(id));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Replace the details of a delivery that has not started transit")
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
    @Operation(summary = "Advance a delivery to its next valid status")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Status changed"),
            @ApiResponse(responseCode = "404", description = "Delivery not found"),
            @ApiResponse(responseCode = "409", description = "Invalid status transition")
    })
    DeliveryResponse changeStatus(@PathVariable UUID id,
                                  @Valid @RequestBody UpdateDeliveryStatusRequest request) {
        return DeliveryResponse.from(service.changeStatus(id, request.status()));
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
}
