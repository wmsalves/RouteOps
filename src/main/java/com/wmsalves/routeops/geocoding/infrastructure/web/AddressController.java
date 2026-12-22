package com.wmsalves.routeops.geocoding.infrastructure.web;

import com.wmsalves.routeops.geocoding.application.AddressSearchService;
import com.wmsalves.routeops.geocoding.domain.AddressMatch;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/addresses")
@Tag(name = "Addresses", description = "Find the coordinates of an address")
public class AddressController {

    private final AddressSearchService service;

    public AddressController(AddressSearchService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Search an address and return up to five matches, best first",
            description = "Meant for a search button: the public provider forbids searching on every keystroke.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Matches, possibly none"),
            @ApiResponse(responseCode = "400", description = "Query too short or too long"),
            @ApiResponse(responseCode = "503", description = "Search not configured, busy or not responding")
    })
    List<AddressMatch> search(@RequestParam @NotBlank @Size(min = 3, max = 200) String query) {
        return service.search(query);
    }
}
