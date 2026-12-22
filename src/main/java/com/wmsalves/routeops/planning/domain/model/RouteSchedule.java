package com.wmsalves.routeops.planning.domain.model;

import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;

/** Horários e distância previstos para uma ordem de paradas, a partir do centro de distribuição e sem o retorno. */
public record RouteSchedule(double distanceKm, LocalTime finish, List<Arrival> arrivals) {

    private static final int LAST_MINUTE_OF_DAY = 24 * 60 - 1;

    public record Arrival(RouteStop stop, LocalTime time, boolean late) {
    }

    public static RouteSchedule of(List<RouteStop> stops, RoutingProfile profile) {
        Progress progress = Progress.start(profile);
        List<Arrival> arrivals = new ArrayList<>();
        for (RouteStop stop : stops) {
            double lateBefore = progress.lateMinutes();
            progress = progress.advance(stop, profile);
            arrivals.add(new Arrival(stop, toTime(progress.arrivalMinute()), progress.lateMinutes() > lateBefore));
        }
        return new RouteSchedule(progress.km(), toTime(progress.freeMinute()), List.copyOf(arrivals));
    }

    public boolean hasLateArrival() {
        return arrivals.stream().anyMatch(Arrival::late);
    }

    /** Uma rota que passa da meia-noite já está atrasada; o horário mostrado para no último minuto do dia. */
    private static LocalTime toTime(double minute) {
        return LocalTime.ofSecondOfDay(Math.min(Math.round(minute), LAST_MINUTE_OF_DAY) * 60L);
    }

    /** Situação do veículo ao longo da rota, em minutos desde a meia-noite. */
    record Progress(GeoPoint position, double km, double arrivalMinute, double freeMinute, double lateMinutes) {

        static Progress start(RoutingProfile profile) {
            double departure = minuteOf(profile.departure());
            return new Progress(profile.depot(), 0, departure, departure, 0);
        }

        /** Quem chega antes da janela espera ela abrir. */
        Progress advance(RouteStop stop, RoutingProfile profile) {
            TravelTable.Leg leg = profile.travel().between(position, stop.location());
            double arrival = Math.max(freeMinute + leg.minutes(), minuteOf(stop.windowStart()));
            double late = Math.max(0, arrival - minuteOf(stop.windowEnd()));
            return new Progress(stop.location(), km + leg.km(), arrival,
                    arrival + profile.serviceTime().toSeconds() / 60.0, lateMinutes + late);
        }

        private static double minuteOf(LocalTime time) {
            return time.toSecondOfDay() / 60.0;
        }
    }
}
