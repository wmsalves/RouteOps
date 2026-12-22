package com.wmsalves.routeops.planning.infrastructure.routing;

import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.TravelTable.Leg;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

/** Fala o protocolo HTTP do OSRM, que recebe e devolve a longitude antes da latitude. */
class OsrmClient {

    private static final String SUCCESS = "Ok";

    private final RestClient client;

    OsrmClient(RestClient client) {
        this.client = client;
    }

    /** Trechos entre todos os pares; a posição é nula quando não há caminho. */
    Leg[][] table(List<GeoPoint> points) {
        TableResponse response = client.get()
                .uri("/table/v1/driving/{coordinates}?annotations=duration,distance", coordinates(points))
                .retrieve()
                .body(TableResponse.class);
        if (response == null || !SUCCESS.equals(response.code()) || !isSquare(response.distances(), points.size())
                || !isSquare(response.durations(), points.size())) {
            throw new RestClientException("The routing server did not return a table");
        }
        Leg[][] legs = new Leg[points.size()][points.size()];
        for (int from = 0; from < legs.length; from++) {
            for (int to = 0; to < legs.length; to++) {
                Double meters = response.distances().get(from).get(to);
                Double seconds = response.durations().get(from).get(to);
                legs[from][to] = meters == null || seconds == null ? null : new Leg(meters / 1_000, seconds / 60);
            }
        }
        return legs;
    }

    List<GeoPoint> route(List<GeoPoint> points) {
        RouteResponse response = client.get()
                .uri("/route/v1/driving/{coordinates}?overview=full&geometries=geojson", coordinates(points))
                .retrieve()
                .body(RouteResponse.class);
        if (response == null || !SUCCESS.equals(response.code()) || response.routes() == null
                || response.routes().isEmpty() || !isLine(response.routes().getFirst().geometry())) {
            throw new RestClientException("The routing server did not return a route");
        }
        return response.routes().getFirst().geometry().coordinates().stream()
                .map(coordinate -> new GeoPoint(coordinate.get(1), coordinate.get(0)))
                .toList();
    }

    private static boolean isSquare(List<List<Double>> matrix, int size) {
        return matrix != null && matrix.size() == size
                && matrix.stream().allMatch(row -> row != null && row.size() == size);
    }

    private static boolean isLine(Geometry geometry) {
        return geometry != null && geometry.coordinates() != null && geometry.coordinates().size() >= 2
                && geometry.coordinates().stream().allMatch(coordinate -> coordinate != null && coordinate.size() >= 2);
    }

    private static String coordinates(List<GeoPoint> points) {
        return points.stream()
                .map(point -> String.format(Locale.ROOT, "%.6f,%.6f", point.longitude(), point.latitude()))
                .collect(Collectors.joining(";"));
    }

    private record TableResponse(String code, List<List<Double>> distances, List<List<Double>> durations) {
    }

    private record RouteResponse(String code, List<Route> routes) {
    }

    private record Route(Geometry geometry) {
    }

    private record Geometry(List<List<Double>> coordinates) {
    }
}
