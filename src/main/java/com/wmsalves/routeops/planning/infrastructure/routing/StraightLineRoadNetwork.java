package com.wmsalves.routeops.planning.infrastructure.routing;

import com.wmsalves.routeops.planning.application.RoadNetwork;
import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.StraightLineTravel;

import java.util.List;

class StraightLineRoadNetwork implements RoadNetwork {

    private final StraightLineTravel travel;

    StraightLineRoadNetwork(StraightLineTravel travel) {
        this.travel = travel;
    }

    @Override
    public Travel travelBetween(List<GeoPoint> points, List<GeoPoint> nearby) {
        return new Travel(travel, true);
    }

    @Override
    public RoadPath pathThrough(List<GeoPoint> points) {
        return new RoadPath(List.copyOf(points), true);
    }
}
