package com.wmsalves.routeops.planning.infrastructure.web;

import com.wmsalves.routeops.planning.application.DailyOverview;
import com.wmsalves.routeops.planning.application.DailyOverviewService;
import com.wmsalves.routeops.planning.application.PlanningSettings;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Operation", description = "Daily overview and the depot where routes start")
public class DashboardController {

    private final DailyOverviewService service;
    private final PlanningSettings settings;

    public DashboardController(DailyOverviewService service, PlanningSettings settings) {
        this.service = service;
        this.settings = settings;
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Get the routes of a day with the progress of each stop; defaults to today")
    DailyOverview overview(@RequestParam(required = false) LocalDate date) {
        return service.get(Optional.ofNullable(date));
    }

    @GetMapping("/depot")
    @Operation(summary = "Get the depot where every route starts")
    PlanningSettings.Depot depot() {
        return settings.depot();
    }
}
