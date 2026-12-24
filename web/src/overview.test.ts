import { describe, expect, it } from 'vitest';
import type { DailyOverview, Delivery, RouteOverview, RoutePlan, StopOverview } from './api/types';
import {
  describeMark, districtOf, failedToReschedule, formatDelay, formatDelivered, freeTicks, isUrgentStop, layoutRoute, nextStopIndex, openRoute, planMarks, positionOf, routeDelay,
  routePulse, routesByDelay, timedStops, timelineOf,
} from './overview';

const stop = (values: Partial<StopOverview>): StopOverview => ({
  deliveryId: 'id', description: 'Entrega', address: 'Endereço', plannedArrival: '09:00:00', status: 'IN_TRANSIT',
  late: false, failureReason: null, rescheduled: false, ...values,
});
const route = (...stops: StopOverview[]) => ({ planId: 'plano', driverName: 'Ana', stops }) as RouteOverview;
const overview = (...routes: RouteOverview[]): DailyOverview =>
  ({ date: '2026-12-21', now: '11:20:00', routes, waitingDeliveries: 0, urgentWaitingDeliveries: 0 });

describe('routePulse', () => {
  it('resume a rota pela parada em pior situação', () => {
    const running = { status: 'IN_PROGRESS' as const };
    expect(routePulse({ ...route(stop({}), stop({ late: true })), ...running })).toBe('late');
    expect(routePulse({ ...route(stop({ status: 'DELIVERED' }), stop({})), ...running })).toBe('on-time');
    expect(routePulse({ ...route(stop({ status: 'DELIVERED' }), stop({ status: 'FAILED' })), ...running })).toBe('finished');
    expect(routePulse({ ...route(stop({ status: 'PLANNED' })), status: 'PLANNED' })).toBe('waiting');
  });
});

describe('openRoute', () => {
  const of = (driverId: string, status: RouteOverview['status']) => ({ driverId, status }) as RouteOverview;
  const ana = (candidate: RouteOverview) => candidate.driverId === 'ana';

  it('prefere a rota na rua à que ainda vai sair e ignora as de outros', () => {
    const running = of('ana', 'IN_PROGRESS');
    expect(openRoute([of('bia', 'IN_PROGRESS'), of('ana', 'PLANNED'), running], ana)).toBe(running);
  });

  it('considera livre quem já concluiu a rota do dia', () => {
    expect(openRoute([of('ana', 'COMPLETED'), of('ana', 'CANCELLED')], ana)).toBeNull();
  });
});

describe('nextStopIndex', () => {
  it('pula as paradas encerradas, mas não as atrasadas', () => {
    expect(nextStopIndex(route(stop({ status: 'DELIVERED' }), stop({ status: 'FAILED' }), stop({ late: true }), stop({})))).toBe(2);
    expect(nextStopIndex(route(stop({ status: 'DELIVERED' })))).toBe(-1);
  });
});

describe('planMarks', () => {
  const plan = (status: RoutePlan['status']) => ({
    status,
    stops: [
      { deliveryId: 'a', plannedArrival: '08:00:00', late: true },
      { deliveryId: 'b', plannedArrival: '09:00:00', late: true },
      { deliveryId: 'c', plannedArrival: '15:00:00', late: false },
    ],
  }) as RoutePlan;
  const deliveries = (status: Delivery['status']) => [
    { id: 'a', status: 'DELIVERED' }, { id: 'b', status }, { id: 'c', status },
  ] as Delivery[];

  it('separa a feita, a próxima e a atrasada, mesmo com o atraso lido antes de a parada ser encerrada', () => {
    expect(planMarks(plan('IN_PROGRESS'), deliveries('IN_TRANSIT'))).toEqual({
      a: { state: 'done', next: false }, b: { state: 'late', next: true }, c: { state: 'transit', next: false },
    });
  });

  it('segue a parada que o motorista escolheu', () => {
    const marks = planMarks(plan('IN_PROGRESS'), deliveries('IN_TRANSIT'), 'c');
    expect(marks.b).toEqual({ state: 'late', next: false });
    expect(marks.c).toEqual({ state: 'transit', next: true });
  });

  it('só tem próxima com a rota na rua e não marca uma rota cancelada', () => {
    expect(planMarks(plan('PLANNED'), deliveries('PLANNED')).b).toEqual({ state: 'late', next: false });
    expect(planMarks(plan('CANCELLED'), deliveries('CREATED'))).toEqual({});
  });

  it('descreve a situação em texto', () => {
    expect(describeMark({ state: 'late', next: true })).toBe('Próxima parada, atrasada');
    expect(describeMark({ state: 'done', next: false })).toBe('Entregue');
    expect(describeMark({ state: 'late', next: false }, true)).toBe('Atrasada, urgente');
  });

  it('só trata como urgente a parada que ainda está aberta', () => {
    expect(isUrgentStop('HIGH', { state: 'late', next: false })).toBe(true);
    expect(isUrgentStop('HIGH')).toBe(true);
    expect(isUrgentStop('HIGH', { state: 'done', next: false })).toBe(false);
    expect(isUrgentStop('NORMAL', { state: 'late', next: false })).toBe(false);
  });
});

describe('routesByDelay', () => {
  it('põe a rota mais atrasada no topo e as encerradas no fim', () => {
    const named = (driverName: string, ...stops: StopOverview[]) => ({ ...route(...stops), driverName, status: 'IN_PROGRESS' }) as RouteOverview;
    const day = overview(
      named('encerrada', stop({ status: 'DELIVERED' })), named('no horário', stop({ plannedArrival: '12:00:00' })),
      named('pouco', stop({ late: true, plannedArrival: '11:00:00' })), named('muito', stop({ late: true, plannedArrival: '09:00:00' })),
    );
    expect(routesByDelay(day).map(({ driverName }) => driverName)).toEqual(['muito', 'pouco', 'no horário', 'encerrada']);
  });
});

describe('routeDelay', () => {
  const late = (plannedArrival: string | null) => route(stop({ status: 'DELIVERED', plannedArrival: '08:00:00' }), stop({ late: true, plannedArrival }));

  it('conta da primeira parada atrasada', () => {
    expect(routeDelay(route(stop({ late: true, plannedArrival: '10:40:00' }), stop({ late: true, plannedArrival: '11:00:00' })), '11:20:00')).toBe(40);
  });

  it('não inventa um número sem atraso, sem a hora de agora, sem horário previsto ou com o previsto para depois da meia-noite', () => {
    expect(routeDelay(route(stop({})), '11:20:00')).toBeNull();
    expect(routeDelay(late('09:00:00'), null)).toBeNull();
    expect(routeDelay(late(null), '11:20:00')).toBeNull();
    expect(routeDelay(late('00:10:00'), '23:50:00')).toBeNull();
  });
});

it('para de avisar um insucesso já reagendado', () => {
  expect(failedToReschedule(route(stop({ status: 'FAILED' }), stop({ status: 'FAILED', rescheduled: true }), stop({})))).toBe(1);
});

describe('timelineOf', () => {
  const day = (now: string | null, ...times: (string | null)[]) => ({ ...overview(route(...times.map((plannedArrival) => stop({ plannedArrival, status: 'DELIVERED' })))), now });

  it('vai da primeira à última hora do dia, com espaço para o nome da última parada', () => {
    expect(timelineOf(day('14:49:00', '08:07:00', '15:00:00'))).toMatchObject({ from: 8 * 60, to: 16 * 60, now: 889, step: 60 });
  });

  it('se estica até a hora de agora e escreve menos horas', () => {
    expect(timelineOf(day('02:10:00', '08:00:00', '15:00:00'))).toMatchObject({ from: 2 * 60, to: 16 * 60, step: 120 });
    expect(timelineOf(day('23:50:00', '01:00:00', '15:00:00'))).toMatchObject({ from: 60, to: 25 * 60, step: 180 });
  });

  it('segue depois da meia-noite em vez de voltar ao começo do dia', () => {
    const night = timelineOf(day('22:00:00', '21:00:00', '23:30:00', '00:20:00'))!;
    expect(night).toMatchObject({ from: 21 * 60, to: 26 * 60 });
    expect(positionOf(night, 24 * 60)).toBe(60);
  });

  it('não existe sem horários e dispensa a hora de agora', () => {
    expect(timelineOf(overview())).toBeNull();
    expect(timelineOf(day('10:00:00', null))).toBeNull();
    expect(timelineOf(day(null, '09:00:00'))).toMatchObject({ from: 9 * 60, now: null });
  });
});

describe('layoutRoute', () => {
  const desk = { width: 1180, phone: false };
  const phone = { width: 358, phone: true };
  const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`;
  const every = (count: number, start: number, step: number) =>
    route(...Array.from({ length: count }, (_, index) => stop({ address: `Bairro ${index}, Contagem`, plannedArrival: clock(start + index * step) })));
  const day = { from: 8 * 60, to: 18 * 60, ticks: [], step: 60, now: null };
  /** O que cada parada ocupa na tela. */
  const boxes = (target: RouteOverview, canvas: typeof desk) => layoutRoute(day, target, canvas).stops.map(({ left, lane, width, flip }) => {
    const x = (left / 100) * canvas.width;
    const size = width ?? 16;
    return { lane, start: flip ? x + 8 - size : x - 8, end: flip ? x + 8 : x - 8 + size };
  });
  const covered = (target: RouteOverview, canvas: typeof desk) => {
    const all = boxes(target, canvas);
    return all.filter((one, index) => all.some((other, at) => at !== index && one.lane === other.lane && one.start < other.end && other.start < one.end));
  };

  it('mantém o nome embaixo do marcador quando há espaço', () => {
    const { crowded, lanes, stops } = layoutRoute(day, every(4, 540, 60), desk);
    expect({ crowded, lanes }).toEqual({ crowded: false, lanes: 1 });
    expect(stops.map(({ width }) => Math.round(width!))).toEqual([118, 118, 118, 708]);
    expect(layoutRoute(day, every(4, 540, 60), phone).stops.every(({ width }) => width === null)).toBe(true);
  });

  it('dá um lugar a cada parada, com o nome à vista no computador', () => {
    for (const crowd of [every(10, 540, 1), every(30, 540, 15), every(5, 540, 0)]) {
      expect(covered(crowd, desk)).toEqual([]);
      expect(covered(crowd, phone)).toEqual([]);
      expect(layoutRoute(day, crowd, desk).stops.every(({ width }) => width! >= 100)).toBe(true);
    }
  });

  it('no celular, só mostra os nomes quando eles não deixam a linha mais alta', () => {
    expect(layoutRoute(day, every(10, 540, 1), phone).stops.every(({ width }) => width !== null)).toBe(true);
    const long = layoutRoute(day, every(30, 540, 15), phone);
    expect(long.stops.every(({ width }) => width === null)).toBe(true);
    expect(long.lanes).toBeLessThanOrEqual(3);
  });

  it('não deixa um nome passar da borda', () => {
    for (const canvas of [desk, phone]) {
      expect(boxes(every(6, 1070, 1), canvas).every(({ start, end }) => start >= -8 && end <= canvas.width + 8)).toBe(true);
    }
  });
});

it('tira do topo as horas que encostariam na hora de agora', () => {
  const timeline = { from: 8 * 60, to: 18 * 60, ticks: [8, 9, 10, 11, 12, 13].map((hour) => hour * 60), step: 60, now: 10 * 60 + 50 };
  const hours = (width: number, phone: boolean) => freeTicks(timeline, { width, phone }).map((tick) => tick / 60);
  expect(hours(1180, false)).toEqual([8, 9, 10, 12, 13]);
  expect(hours(358, true)).toEqual([8, 9, 12, 13]);
  expect(freeTicks({ ...timeline, now: null }, { width: 358, phone: true })).toEqual(timeline.ticks);
});

describe('timedStops', () => {
  const at = (now: number | null, ...stops: Partial<StopOverview>[]) => timedStops(route(...stops.map(stop)), now).map(({ minutes }) => minutes);
  const times = (...clocks: string[]) => clocks.map((plannedArrival) => ({ plannedArrival }));

  it('só conta outro dia quando a rota passa da meia-noite', () => {
    expect(at(null, ...times('23:55:00', '00:10:00', '00:50:00'))).toEqual([1435, 1450, 1490]);
    expect(at(null, ...times('10:50:00', '10:40:00', '11:00:00'))).toEqual([650, 640, 660]);
  });

  it('põe depois da meia-noite a rota que só começa no outro dia', () => {
    expect(at(1430, ...times('00:10:00', '00:50:00'))).toEqual([1450, 1490]);
  });

  it('mantém de manhã a parada atrasada, a encerrada e a que acabou de passar da hora', () => {
    expect(at(1430, { plannedArrival: '00:10:00', late: true })).toEqual([10]);
    expect(at(1430, { plannedArrival: '08:00:00', status: 'DELIVERED' })).toEqual([480]);
    expect(at(490, ...times('08:00:00'))).toEqual([480]);
  });
});

it('concorda com o total de paradas', () => {
  expect(formatDelivered(1, 5)).toBe('1 de 5 entregues');
  expect(formatDelivered(1, 1)).toBe('1 de 1 entregue');
});

it('tira o bairro do endereço', () => {
  expect(districtOf('Lourdes, Belo Horizonte')).toBe('Lourdes');
  expect(districtOf('Rua dos Aimorés, 120, Funcionários, Belo Horizonte')).toBe('Funcionários');
  expect(districtOf('Av. do Contorno, 900, apto 3 - Savassi, Belo Horizonte - MG, 30110-000')).toBe('Savassi');
  expect(districtOf('Rua A, 10, Contagem - MG')).toBe('Rua A');
  expect(districtOf('Rua A')).toBe('Rua A');
});

it('formata atrasos longos em horas', () => {
  expect(formatDelay(40)).toBe('40 min');
  expect(formatDelay(120)).toBe('2 h');
  expect(formatDelay(135)).toBe('2 h 15 min');
});
