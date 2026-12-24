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

/** "1 de 5 entregues": quem manda no plural é o total. */
export function formatDelivered(delivered: number, total: number): string {
  return `${delivered} de ${total} ${total === 1 ? 'entregue' : 'entregues'}`;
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

const DAY = 24 * 60;
const SMALL_STEP = 2 * 60;

/** Minutos de atraso da rota, contados da primeira parada atrasada. Nulo sem atraso ou quando não dá para medir. */
export function routeDelay(route: RouteOverview, now: string | null): number | null {
  const first = timedStops(route, now === null ? null : minutesOf(now)).find(({ stop }) => stopState(stop) === 'late');
  const delay = first && now ? minutesOf(now) - first.minutes : 0;
  return delay > 0 ? delay : null;
}

const PULSE_ORDER: RoutePulse[] = ['late', 'on-time', 'waiting', 'finished'];

/** Quem está mais atrasado vem primeiro, e quem já encerrou fica no fim. */
export function routesByDelay({ routes, now }: DailyOverview): RouteOverview[] {
  const rank = (route: RouteOverview) => PULSE_ORDER.indexOf(routePulse(route));
  return [...routes].sort((a, b) => rank(a) - rank(b) || (routeDelay(b, now) ?? 0) - (routeDelay(a, now) ?? 0));
}

/** Paradas não entregues que ainda esperam alguém reagendar. */
export function failedToReschedule(route: RouteOverview): number {
  return route.stops.filter((stop) => stop.status === 'FAILED' && !stop.rescheduled).length;
}

export interface TimedStop {
  stop: StopOverview;
  minutes: number;
}

/**
 * Paradas com horário, em minutos desde o começo do dia. A rota que passa da meia-noite segue em 24:10, e não volta para 00:10.
 * Um recuo pequeno não é outro dia.
 */
export function timedStops(route: RouteOverview, now: number | null): TimedStop[] {
  const first = route.stops.find((stop) => stop.plannedArrival);
  let previous = 0;
  // Aberta, sem atraso e com o horário já passado: a primeira parada só pode ser depois da meia-noite.
  let days = first && now !== null && isPending(first) && !first.late && minutesOf(first.plannedArrival!) < now - SMALL_STEP ? 1 : 0;
  return route.stops.flatMap((stop) => {
    if (!stop.plannedArrival) return [];
    const clock = minutesOf(stop.plannedArrival);
    if (clock + days * DAY < previous - SMALL_STEP) days += 1;
    const minutes = clock + days * DAY;
    previous = minutes;
    return [{ stop, minutes }];
  });
}

export interface Timeline {
  /** Início e fim da faixa, em minutos e sempre em horas cheias. */
  from: number;
  to: number;
  /** Horas escritas no topo: com a faixa longa, nem todas cabem. */
  ticks: number[];
  step: number;
  now: number | null;
}

/** Espaço depois da última parada para o nome dela caber. */
const ROOM_AFTER = 45;

/** Faixa de horas que cabe todas as paradas do dia e a hora de agora. Nulo quando nenhuma parada tem horário. */
export function timelineOf({ routes, now: clock }: DailyOverview): Timeline | null {
  const now = clock ? minutesOf(clock) : null;
  const times = routes.flatMap((route) => timedStops(route, now).map(({ minutes }) => minutes));
  if (times.length === 0) return null;
  const shown = now === null ? times : [...times, now];
  const from = Math.floor(Math.min(...shown) / 60) * 60;
  const to = Math.ceil((Math.max(...shown) + ROOM_AFTER) / 60) * 60;
  const hours = (to - from) / 60;
  const step = (hours <= 12 ? 1 : hours <= 20 ? 2 : 3) * 60;
  const ticks = Array.from({ length: Math.ceil((to - from) / step) }, (_, index) => from + index * step);
  return { from, to, ticks, step, now };
}

/** Posição de um horário na faixa, de 0 a 100. */
export function positionOf({ from, to }: Timeline, minutes: number): number {
  return ((minutes - from) / (to - from)) * 100;
}

/** Largura da linha do tempo, em pixels. No celular os nomes não cabem embaixo dos marcadores. */
export interface Canvas {
  width: number;
  phone: boolean;
}

/** Espaço ocupado pela etiqueta da hora de agora, que não passa das bordas. */
const NOW_WIDTH = 52;

/** Horas do topo que não encostam na etiqueta da hora de agora. */
export function freeTicks(timeline: Timeline, { width, phone }: Canvas): number[] {
  if (timeline.now === null) return timeline.ticks;
  const pixels = (minutes: number) => (positionOf(timeline, minutes) / 100) * width;
  const now = Math.min(Math.max(pixels(timeline.now), NOW_WIDTH / 2), width - NOW_WIDTH / 2);
  const [start, end] = [now - NOW_WIDTH / 2 - 4, now + NOW_WIDTH / 2];
  return timeline.ticks.filter((tick) => pixels(tick) + (phone ? 22 : 46) < start || pixels(tick) > end);
}

export interface PlacedStop extends TimedStop {
  left: number;
  /** Faixa em que a parada fica: as que se cobririam descem uma embaixo da outra. */
  lane: number;
  /** Largura do nome, em pixels, ou nulo quando ele não aparece. */
  width: number | null;
  /** Perto da borda direita, o nome vai para a esquerda do marcador. */
  flip: boolean;
}

export interface RouteLayout {
  stops: PlacedStop[];
  lanes: number;
  /** Com pouco espaço entre as paradas, o nome fica ao lado do marcador, e não embaixo. */
  crowded: boolean;
}

const MARK_WIDTH = 18;
/** Com menos que isto, um nome embaixo do marcador não dá para ler. */
const NAME_BELOW = 43;

/** Largura estimada do nome e do horário ao lado do marcador. O que passar dela é cortado, então nada se cobre. */
function nameBeside(stop: StopOverview): number {
  return MARK_WIDTH + 50 + Math.min(districtOf(stop.address).length * 7.2, 150);
}

/** Dá a cada parada um lugar só dela, sempre no horário previsto. */
export function layoutRoute(timeline: Timeline, route: RouteOverview, { width, phone }: Canvas): RouteLayout {
  const stops = timedStops(route, timeline.now).map((timed) => {
    const left = positionOf(timeline, timed.minutes);
    return { ...timed, left, x: (left / 100) * width };
  });
  const rooms = stops.map(({ x }, index) => (stops[index + 1]?.x ?? (phone ? Infinity : width)) - x);
  if (rooms.every((room) => room >= (phone ? MARK_WIDTH : NAME_BELOW))) {
    return {
      stops: stops.map(({ x, ...stop }, index) => ({ ...stop, lane: 0, width: phone ? null : rooms[index], flip: false })),
      lanes: 1, crowded: false,
    };
  }

  const inLanes = (named: boolean): RouteLayout => {
    const lanes: [start: number, end: number][][] = [];
    const placed = stops.map(({ x, ...stop }) => {
      const [before, after] = [x + MARK_WIDTH / 2, width - x + MARK_WIDTH / 2];
      const wanted = named ? nameBeside(stop.stop) : MARK_WIDTH;
      const flip = named && after < wanted && before > after;
      const size = named ? Math.min(wanted, flip ? before : after) : wanted;
      const start = flip ? x + MARK_WIDTH / 2 - size : x - MARK_WIDTH / 2;
      let lane = lanes.findIndex((taken) => taken.every(([from, to]) => start + size <= from || start >= to));
      if (lane < 0) lane = lanes.push([]) - 1;
      lanes[lane].push([start, start + size]);
      return { ...stop, lane, width: named ? size : null, flip };
    });
    return { stops: placed, lanes: lanes.length, crowded: true };
  };
  const named = inLanes(true);
  if (!phone) return named;
  // No celular, os nomes só entram quando não deixam a linha mais alta.
  const bare = inLanes(false);
  return named.lanes <= bare.lanes ? named : bare;
}

const STREET = /^(rua|r\.|avenida|av\.?|alameda|al\.|travessa|tv\.|praça|pça\.?|rodovia|rod\.|estrada|largo|beco|via)\s/i;
/** Número, complemento, CEP e estado. */
const NOT_A_PLACE = /^(\d|n[º°.]|s\/n|ap\b|apto|apartamento|bloco|sala|loja|casa|[A-Z]{2}$)/;

/** O bairro de um endereço, para os lugares em que ele inteiro não cabe. Sem bairro, a rua. */
export function districtOf(address: string): string {
  const parts = address.split(/,|\s[-–]\s/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0 || !STREET.test(parts[0])) return parts[0] ?? address;
  const places = parts.slice(1).filter((part) => !NOT_A_PLACE.test(part));
  // Com um nome só depois da rua, ele costuma ser o da cidade.
  return places.length > 1 ? places[0] : parts[0];
}

export function formatDelay(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}
