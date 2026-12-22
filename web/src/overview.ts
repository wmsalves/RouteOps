import type { DailyOverview, RouteOverview, StopOverview } from './api/types';

/** Situação de uma parada na tela: junta o status da entrega com o atraso calculado pela API. */
export type StopState = 'done' | 'transit' | 'late' | 'failed' | 'planned' | 'cancelled';

export const stopStateLabels: Record<StopState, string> = {
  done: 'Entregue',
  transit: 'Em trânsito',
  late: 'Atrasada',
  failed: 'Insucesso',
  planned: 'Planejada',
  cancelled: 'Cancelada',
};

export function stopState(stop: StopOverview): StopState {
  if (stop.late) return 'late';
  if (stop.status === 'DELIVERED') return 'done';
  if (stop.status === 'IN_TRANSIT') return 'transit';
  if (stop.status === 'FAILED') return 'failed';
  if (stop.status === 'CANCELLED') return 'cancelled';
  return 'planned';
}

export function countStops(routes: RouteOverview[]): Record<StopState, number> {
  const counts: Record<StopState, number> = { done: 0, transit: 0, late: 0, failed: 0, planned: 0, cancelled: 0 };
  routes.forEach((route) => route.stops.forEach((stop) => { counts[stopState(stop)]++; }));
  return counts;
}

export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export interface TimeScale {
  start: number;
  end: number;
}

/** Horas cheias que cobrem todas as paradas, com ao menos o horário comercial. */
export function timeScale(overview: DailyOverview): TimeScale {
  const times = overview.routes.flatMap((route) => route.stops)
    .flatMap((stop) => (stop.plannedArrival ? [minutesOf(stop.plannedArrival)] : []));
  return {
    start: Math.floor(Math.min(7 * 60 + 30, ...times.map((time) => time - 20)) / 60) * 60,
    end: Math.ceil(Math.max(18 * 60, ...times.map((time) => time + 20)) / 60) * 60,
  };
}

export function positionOf(minutes: number, scale: TimeScale): number {
  return ((minutes - scale.start) / (scale.end - scale.start)) * 100;
}

/**
 * Posições em porcentagem, uma por parada. Paradas próximas são afastadas para continuarem legíveis e clicáveis,
 * então a posição é aproximada; o horário exato aparece nos detalhes.
 */
export function stopPositions(stops: StopOverview[], scale: TimeScale, gap = 2.9): number[] {
  const first = 2;
  const last = 98;
  const step = Math.min(gap, (last - first) / Math.max(1, stops.length - 1));
  const positions: number[] = [];
  stops.forEach((stop, index) => {
    const previous = index === 0 ? first - step : positions[index - 1];
    const wanted = stop.plannedArrival ? positionOf(minutesOf(stop.plannedArrival), scale) : previous + step;
    positions.push(Math.max(wanted, previous + step));
  });
  for (let index = positions.length - 1, limit = last; index >= 0; index--, limit -= step) {
    positions[index] = Math.min(positions[index], limit);
  }
  return positions;
}

export type Alert =
  | { kind: 'late'; route: RouteOverview; stopIndex: number; minutes: number; others: number }
  | { kind: 'failed'; route: RouteOverview; stopIndex: number }
  | { kind: 'urgent'; count: number };

/** Uma rota atrasada gera um único aviso, na primeira parada atrasada, porque as seguintes são consequência. */
export function alertsOf(overview: DailyOverview): Alert[] {
  const alerts: Alert[] = [];
  for (const route of overview.routes) {
    const late = route.stops.flatMap((stop, index) => (stop.late ? [index] : []));
    const arrival = late.length > 0 ? route.stops[late[0]].plannedArrival : null;
    if (arrival) {
      const now = overview.now ? minutesOf(overview.now) : 24 * 60;
      alerts.push({ kind: 'late', route, stopIndex: late[0], minutes: now - minutesOf(arrival), others: late.length - 1 });
    }
    route.stops.forEach((stop, stopIndex) => {
      if (stop.status === 'FAILED' && !stop.rescheduled) alerts.push({ kind: 'failed', route, stopIndex });
    });
  }
  if (overview.urgentWaitingDeliveries > 0) alerts.push({ kind: 'urgent', count: overview.urgentWaitingDeliveries });
  return alerts;
}

export function formatDelay(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}
