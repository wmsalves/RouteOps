package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * Sugere a ordem de atendimento das entregas, sendo cada entrega coletada e concluída antes da próxima.
 * As prioridades são atendidas em faixas (alta, normal, baixa) e a distância é reduzida dentro de cada faixa.
 *
 * <p>É uma heurística (vizinho mais próximo seguido de 2-opt): não garante a menor distância possível.
 * As distâncias são em linha reta, e não pelas ruas, então servem para comparar ordens, não para estimar trajetos.
 */
public final class RouteOptimizer {

    private static final double EARTH_RADIUS_KM = 6371.0;
    private static final List<DeliveryPriority> PRIORITY_ORDER =
            List.of(DeliveryPriority.HIGH, DeliveryPriority.NORMAL, DeliveryPriority.LOW);

    private RouteOptimizer() {
    }

    public record Point(double latitude, double longitude) {
    }

    public record Stop(UUID deliveryId, Point pickup, Point dropoff, DeliveryPriority priority) {
    }

    public static List<Stop> optimize(List<Stop> stops) {
        List<Stop> route = new ArrayList<>();
        for (DeliveryPriority priority : PRIORITY_ORDER) {
            List<Stop> tier = stops.stream().filter(stop -> stop.priority() == priority).toList();
            if (!tier.isEmpty()) {
                route.addAll(bestOrder(tier, route.isEmpty() ? null : route.getLast().dropoff()));
            }
        }
        return route;
    }

    public static double distanceKm(List<Stop> stops) {
        return distanceKm(stops, null);
    }

    /** Compara a ordem recebida com a do vizinho mais próximo, assim a sugestão nunca piora a ordem dentro da faixa. */
    private static List<Stop> bestOrder(List<Stop> tier, Point origin) {
        List<List<Stop>> candidates = new ArrayList<>();
        candidates.add(improve(tier, origin));
        if (origin != null) {
            candidates.add(improve(nearestNeighbor(tier, origin), origin));
        } else {
            tier.stream()
                    .map(start -> improve(nearestNeighborFrom(start, tier), null))
                    .min(Comparator.comparingDouble(order -> distanceKm(order, null)))
                    .ifPresent(candidates::add);
        }
        return candidates.stream()
                .min(Comparator.comparingDouble(order -> distanceKm(order, origin)))
                .orElseThrow();
    }

    private static List<Stop> nearestNeighborFrom(Stop start, List<Stop> tier) {
        List<Stop> others = new ArrayList<>(tier);
        others.remove(start);
        List<Stop> order = new ArrayList<>();
        order.add(start);
        order.addAll(nearestNeighbor(others, start.dropoff()));
        return order;
    }

    private static List<Stop> nearestNeighbor(List<Stop> stops, Point origin) {
        List<Stop> remaining = new ArrayList<>(stops);
        List<Stop> order = new ArrayList<>();
        Point current = origin;
        while (!remaining.isEmpty()) {
            Point from = current;
            Stop next = remaining.stream()
                    .min(Comparator.comparingDouble(stop -> haversineKm(from, stop.pickup())))
                    .orElseThrow();
            remaining.remove(next);
            order.add(next);
            current = next.dropoff();
        }
        return order;
    }

    /** 2-opt: inverte trechos enquanto isso encurtar o caminho, recalculando-o porque a ida e a volta diferem. */
    private static List<Stop> improve(List<Stop> initial, Point origin) {
        List<Stop> best = new ArrayList<>(initial);
        double bestDistance = distanceKm(best, origin);
        boolean improved = true;
        while (improved) {
            improved = false;
            for (int start = 0; start < best.size() - 1; start++) {
                for (int end = start + 1; end < best.size(); end++) {
                    List<Stop> candidate = reversed(best, start, end);
                    double distance = distanceKm(candidate, origin);
                    if (distance < bestDistance - 1e-9) {
                        best = candidate;
                        bestDistance = distance;
                        improved = true;
                    }
                }
            }
        }
        return best;
    }

    private static List<Stop> reversed(List<Stop> order, int start, int end) {
        List<Stop> result = new ArrayList<>(order);
        for (int index = start; index <= end; index++) {
            result.set(index, order.get(end - (index - start)));
        }
        return result;
    }

    private static double distanceKm(List<Stop> stops, Point origin) {
        double total = 0;
        Point current = origin;
        for (Stop stop : stops) {
            if (current != null) {
                total += haversineKm(current, stop.pickup());
            }
            total += haversineKm(stop.pickup(), stop.dropoff());
            current = stop.dropoff();
        }
        return total;
    }

    private static double haversineKm(Point from, Point to) {
        double latitudeDelta = Math.toRadians(to.latitude() - from.latitude());
        double longitudeDelta = Math.toRadians(to.longitude() - from.longitude());
        double a = Math.pow(Math.sin(latitudeDelta / 2), 2)
                + Math.cos(Math.toRadians(from.latitude())) * Math.cos(Math.toRadians(to.latitude()))
                * Math.pow(Math.sin(longitudeDelta / 2), 2);
        return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
    }
}
