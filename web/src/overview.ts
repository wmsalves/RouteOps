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

export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function deliveredCount(route: RouteOverview): number {
  return route.stops.filter((stop) => stop.status === 'DELIVERED').length;
}

/** Primeira parada que ainda não foi encerrada. */
export function nextStop(route: RouteOverview): StopOverview | undefined {
  return route.stops.find((stop) => ['transit', 'late', 'planned'].includes(stopState(stop)));
}

/** Situação de uma rota inteira, resumida em uma palavra no cartão. */
export type RoutePulse = 'late' | 'on-time' | 'waiting' | 'finished';

export const routePulseLabels: Record<RoutePulse, string> = {
  late: 'Atrasada',
  'on-time': 'No horário',
  waiting: 'A iniciar',
  finished: 'Encerrada',
};

export function routePulse(route: RouteOverview): RoutePulse {
  if (route.stops.some((stop) => stop.late)) return 'late';
  if (!nextStop(route)) return 'finished';
  return route.status === 'PLANNED' ? 'waiting' : 'on-time';
}

/** Rota em andamento, e sem atraso, com a próxima chegada mais cedo. */
export function featuredRoute(overview: DailyOverview): RouteOverview | null {
  const arrival = (route: RouteOverview) => nextStop(route)?.plannedArrival;
  return overview.routes
    .filter((route) => route.status === 'IN_PROGRESS' && routePulse(route) === 'on-time' && arrival(route))
    .sort((a, b) => arrival(a)!.localeCompare(arrival(b)!))[0] ?? null;
}

export type Alert =
  | { kind: 'late'; route: RouteOverview; stopIndex: number; minutes: number }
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
      alerts.push({ kind: 'late', route, stopIndex: late[0], minutes: now - minutesOf(arrival) });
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
