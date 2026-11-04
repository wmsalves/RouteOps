package com.wmsalves.routeops.planning.application;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record CreateRoutePlanCommand(UUID driverId, UUID vehicleId, LocalDate plannedDate, List<UUID> deliveryIds) {
}
