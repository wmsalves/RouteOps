package com.wmsalves.routeops.planning.domain.model;

import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.planning.domain.model.RouteSchedule.Progress;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Sugere a ordem de atendimento de uma rota que sai carregada do centro de distribuição.
 * As prioridades são atendidas em faixas (alta, normal, baixa). Dentro de cada faixa, evitar atrasos pesa mais do
 * que encurtar o caminho.
 *
 * <p>É uma heurística (vizinho mais próximo, seguido de inversões e mudanças de posição): não garante a menor
 * distância possível. As distâncias são estimadas pela linha reta, então servem para comparar ordens.
 */
public final class RouteOptimizer {

    private static final List<DeliveryPriority> PRIORITY_ORDER =
            List.of(DeliveryPriority.HIGH, DeliveryPriority.NORMAL, DeliveryPriority.LOW);

    /** Quilômetros que valem um minuto de atraso: alto o bastante para nenhuma economia compensar um atraso. */
    private static final double LATE_MINUTE_COST_KM = 1_000;

    private RouteOptimizer() {
    }

    public static List<RouteStop> optimize(List<RouteStop> stops, RoutingProfile profile) {
        List<RouteStop> route = new ArrayList<>();
        Progress progress = Progress.start(profile);
        for (DeliveryPriority priority : PRIORITY_ORDER) {
            List<RouteStop> tier = stops.stream().filter(stop -> stop.priority() == priority).toList();
            for (RouteStop stop : bestOrder(tier, progress, profile)) {
                route.add(stop);
                progress = progress.advance(stop, profile);
            }
        }
        return route;
    }

    /** Parte também da ordem recebida, assim a sugestão nunca é pior do que ela dentro da faixa. */
    private static List<RouteStop> bestOrder(List<RouteStop> tier, Progress start, RoutingProfile profile) {
        List<RouteStop> byDeadline = tier.stream().sorted(Comparator.comparing(RouteStop::windowEnd)).toList();
        return List.of(tier, nearestNeighbor(tier, start.position()), byDeadline).stream()
                .map(candidate -> improve(candidate, start, profile))
                .min(Comparator.comparingDouble(order -> cost(order, start, profile)))
                .orElseThrow();
    }

    private static List<RouteStop> nearestNeighbor(List<RouteStop> stops, GeoPoint origin) {
        List<RouteStop> remaining = new ArrayList<>(stops);
        List<RouteStop> order = new ArrayList<>();
        GeoPoint current = origin;
        while (!remaining.isEmpty()) {
            GeoPoint from = current;
            RouteStop next = remaining.stream()
                    .min(Comparator.comparingDouble(stop -> from.distanceKmTo(stop.location())))
                    .orElseThrow();
            remaining.remove(next);
            order.add(next);
            current = next.location();
        }
        return order;
    }

    /** Inverte trechos (2-opt) e muda paradas de posição enquanto isso reduzir o custo. */
    private static List<RouteStop> improve(List<RouteStop> initial, Progress start, RoutingProfile profile) {
        List<RouteStop> best = new ArrayList<>(initial);
        double bestCost = cost(best, start, profile);
        boolean improved = true;
        while (improved) {
            improved = false;
            for (int from = 0; from < best.size(); from++) {
                for (int to = 0; to < best.size(); to++) {
                    if (from == to) {
                        continue;
                    }
                    List<RouteStop> candidate = from < to ? reversed(best, from, to) : moved(best, from, to);
                    double candidateCost = cost(candidate, start, profile);
                    if (candidateCost < bestCost - 1e-9) {
                        best = candidate;
                        bestCost = candidateCost;
                        improved = true;
                    }
                }
            }
        }
        return best;
    }

    private static List<RouteStop> reversed(List<RouteStop> order, int start, int end) {
        List<RouteStop> result = new ArrayList<>(order);
        for (int index = start; index <= end; index++) {
            result.set(index, order.get(end - (index - start)));
        }
        return result;
    }

    private static List<RouteStop> moved(List<RouteStop> order, int from, int to) {
        List<RouteStop> result = new ArrayList<>(order);
        result.add(to, result.remove(from));
        return result;
    }

    private static double cost(List<RouteStop> order, Progress start, RoutingProfile profile) {
        Progress progress = start;
        for (RouteStop stop : order) {
            progress = progress.advance(stop, profile);
        }
        return progress.km() + progress.lateMinutes() * LATE_MINUTE_COST_KM;
    }
}
