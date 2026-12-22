package com.wmsalves.routeops.planning.infrastructure.routing;

import com.wmsalves.routeops.planning.application.RoadNetwork;
import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.TravelTable.Leg;
import com.wmsalves.routeops.shared.infrastructure.http.OutboundMeter;
import com.wmsalves.routeops.shared.infrastructure.http.RecentCache;
import com.wmsalves.routeops.shared.infrastructure.http.RequestPacer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClientException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;

/** Usa os caminhos do OSRM e recorre à linha reta quando o servidor não responde ou está com muitas chamadas. */
class OsrmRoadNetwork implements RoadNetwork {

    private static final Logger log = LoggerFactory.getLogger(OsrmRoadNetwork.class);

    /** Limite padrão de pontos de uma tabela no OSRM. */
    private static final int MAX_TABLE_POINTS = 100;
    private static final int CACHED_LEGS = 50_000;
    private static final int CACHED_PATHS = 200;
    private static final Duration MAXIMUM_WAIT = Duration.ofSeconds(3);
    /** Depois de uma falha, não faz cada clique do operador esperar de novo o tempo limite. */
    private static final Duration PAUSE_AFTER_FAILURE = Duration.ofSeconds(30);

    private final OsrmClient client;
    private final RoadNetwork fallback;
    private final double trafficFactor;
    private final RequestPacer pacer;
    private final OutboundMeter meter;
    private final Clock clock;
    private final RecentCache<Trip, Leg> legs = new RecentCache<>(CACHED_LEGS);
    private final RecentCache<List<GeoPoint>, List<GeoPoint>> paths = new RecentCache<>(CACHED_PATHS);
    private volatile Instant pausedUntil = Instant.MIN;

    private record Trip(GeoPoint from, GeoPoint to) {
    }

    OsrmRoadNetwork(OsrmClient client, RoadNetwork fallback, double trafficFactor, RequestPacer pacer,
                    OutboundMeter meter, Clock clock) {
        this.client = client;
        this.fallback = fallback;
        this.trafficFactor = trafficFactor;
        this.pacer = pacer;
        this.meter = meter;
        this.clock = clock;
    }

    @Override
    public Travel travelBetween(List<GeoPoint> points, List<GeoPoint> nearby) {
        List<GeoPoint> required = points.stream().distinct().toList();
        Map<Trip, Leg> known = new HashMap<>();
        if (!collect(required, known) && !(load(required, nearby) && collect(required, known))) {
            return fallback.travelBetween(points, nearby);
        }
        return new Travel((from, to) -> known.get(new Trip(from, to)), false);
    }

    /** Copia os trechos do cache, para a resposta não depender do que for descartado dele depois. */
    private boolean collect(List<GeoPoint> points, Map<Trip, Leg> known) {
        for (GeoPoint from : points) {
            for (GeoPoint to : points) {
                Trip trip = new Trip(from, to);
                Optional<Leg> leg = from.equals(to) ? Optional.of(new Leg(0, 0)) : legs.get(trip);
                if (leg.isEmpty()) {
                    return false;
                }
                known.put(trip, leg.get());
            }
        }
        return true;
    }

    private boolean load(List<GeoPoint> required, List<GeoPoint> nearby) {
        Set<GeoPoint> selected = new LinkedHashSet<>(required);
        nearby.stream().limit(Math.max(0, MAX_TABLE_POINTS - selected.size())).forEach(selected::add);
        List<GeoPoint> points = List.copyOf(selected);
        return ask(() -> client.table(points)).map(table -> {
            for (int from = 0; from < table.length; from++) {
                for (int to = 0; to < table.length; to++) {
                    if (table[from][to] != null) {
                        Leg leg = table[from][to];
                        legs.put(new Trip(points.get(from), points.get(to)),
                                new Leg(leg.km(), leg.minutes() * trafficFactor));
                    }
                }
            }
            return true;
        }).orElse(false);
    }

    @Override
    public RoadPath pathThrough(List<GeoPoint> points) {
        if (points.size() < 2) {
            return fallback.pathThrough(points);
        }
        List<GeoPoint> key = List.copyOf(points);
        return paths.get(key)
                .or(() -> {
                    Optional<List<GeoPoint>> path = ask(() -> client.route(key));
                    path.ifPresent(found -> paths.put(key, found));
                    return path;
                })
                .map(path -> new RoadPath(path, false))
                .orElseGet(() -> fallback.pathThrough(points));
    }

    private <R> Optional<R> ask(Supplier<R> call) {
        if (clock.instant().isBefore(pausedUntil)) {
            meter.skipped("paused");
            return Optional.empty();
        }
        if (!pacer.awaitTurn(MAXIMUM_WAIT)) {
            meter.skipped("busy");
            return Optional.empty();
        }
        try {
            return Optional.of(meter.time(call));
        } catch (RestClientException exception) {
            pausedUntil = clock.instant().plus(PAUSE_AFTER_FAILURE);
            // Só o tipo do erro: a mensagem traz a URL e, com ela, a localização das entregas.
            log.warn("The routing server failed ({}); using straight lines for {} seconds",
                    exception.getClass().getSimpleName(), PAUSE_AFTER_FAILURE.toSeconds());
            return Optional.empty();
        }
    }
}
