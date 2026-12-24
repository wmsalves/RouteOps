import type { DailyOverview, Delivery, RouteOverview, RoutePlan, RoutePlanStatus, StopOverview } from './api/types';
import { isFinished } from './rules';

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

const OPEN_STATES: StopState[] = ['transit', 'late', 'planned'];

type StopProgress = Pick<StopOverview, 'deliveryId' | 'status' | 'late'>;

export function stopState(stop: Pick<StopProgress, 'status' | 'late'>): StopState {
  // A parada pode ter sido encerrada depois da leitura que trouxe o atraso.
  if (stop.late && !isFinished(stop.status)) return 'late';
  if (stop.status === 'DELIVERED') return 'done';
  if (stop.status === 'IN_TRANSIT') return 'transit';
  if (stop.status === 'FAILED') return 'failed';
  if (stop.status === 'CANCELLED') return 'cancelled';
  return 'planned';
}

/** O que o número de uma parada mostra, nas listas e no mapa. */
export interface StopMark {
  state: StopState;
  next: boolean;
}

export type StopMarks = Record<string, StopMark>;

/** Só há próxima parada com a rota na rua. `chosenId` é a que o motorista escolheu atender antes. */
export function stopMarks(status: RoutePlanStatus, stops: StopProgress[], chosenId?: string): StopMarks {
  const next = status === 'IN_PROGRESS' ? chosenId ?? stops.find(isPending)?.deliveryId : undefined;
  return Object.fromEntries(stops.map((stop) => [stop.deliveryId, { state: stopState(stop), next: stop.deliveryId === next }]));
}

/** Junta o atraso, que vem na rota, com a situação de cada entrega. As de uma rota cancelada podem já estar em outra. */
export function planMarks(plan: RoutePlan, deliveries: Delivery[], chosenId?: string): StopMarks {
  if (plan.status === 'CANCELLED') return {};
  return stopMarks(plan.status, deliveries.map((delivery) => ({
    deliveryId: delivery.id, status: delivery.status, late: plan.stops.find((stop) => stop.deliveryId === delivery.id)?.late ?? false,
  })), chosenId);
}

/** Encerrada a parada, a urgência dela não importa mais. */
export function isUrgentStop(priority: Delivery['priority'], mark?: StopMark): boolean {
  return priority === 'HIGH' && (!mark || OPEN_STATES.includes(mark.state));
}

export function describeMark({ state, next }: StopMark, urgent = false): string {
  const situation = next ? `Próxima parada, ${stopStateLabels[state].toLowerCase()}` : stopStateLabels[state];
  return urgent ? `${situation}, urgente` : situation;
}

export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function deliveredCount(route: RouteOverview): number {
  return route.stops.filter((stop) => stop.status === 'DELIVERED').length;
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
  if (pendingCount(route) === 0) return 'finished';
  return route.status === 'PLANNED' ? 'waiting' : 'on-time';
}

export interface Arrival {
  route: RouteOverview;
  stop: StopOverview;
}

/** Próximas chegadas do dia, de todas as rotas. As atrasadas ficam de fora porque já aparecem nos alertas. */
export function upcomingArrivals(overview: DailyOverview, limit: number): Arrival[] {
  return overview.routes
    .flatMap((route) => route.stops.map((stop) => ({ route, stop })))
    .filter(({ stop }) => stop.plannedArrival && ['transit', 'planned'].includes(stopState(stop)))
    .sort((a, b) => a.stop.plannedArrival!.localeCompare(b.stop.plannedArrival!))
    .slice(0, limit);
}

/** Explica a lista vazia de chegadas: com tudo atrasado, dizer que nada está previsto esconderia o problema. */
export function noArrivalsMessage(overview: DailyOverview): string {
  const pending = overview.routes.flatMap((route) => route.stops.filter(isPending));
  return pending.length > 0 && pending.every((stop) => stop.late)
    ? 'Todas as paradas restantes estão atrasadas.'
    : 'Nenhuma chegada prevista para o resto do dia.';
}

function isPending(stop: Pick<StopProgress, 'status' | 'late'>): boolean {
  return OPEN_STATES.includes(stopState(stop));
}

export function pendingCount(route: RouteOverview): number {
  return route.stops.filter(isPending).length;
}

/** Posição da próxima parada, ou -1 quando a rota já foi encerrada. */
export function nextStopIndex(route: RouteOverview): number {
  return route.stops.findIndex(isPending);
}

/** Rota do dia que ainda ocupa alguém: a que está na rua ou, sem nenhuma, a que ainda vai sair. */
export function openRoute(routes: RouteOverview[], matches: (route: RouteOverview) => boolean): RouteOverview | null {
  const mine = routes.filter(matches);
  return mine.find((route) => route.status === 'IN_PROGRESS') ?? mine.find((route) => route.status === 'PLANNED') ?? null;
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
