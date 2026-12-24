import { describe, expect, it } from 'vitest';
import type { DailyOverview, Delivery, RouteOverview, RoutePlan, StopOverview } from './api/types';
import {
  describeMark, districtOf, failedToReschedule, formatDelay, isUrgentStop, nextStopIndex, openRoute, placeStops, planMarks, positionOf, routeDelay,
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
  const day = (now: string | null, ...times: (string | null)[]) => ({ ...overview(route(...times.map((plannedArrival) => stop({ plannedArrival })))), now });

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

it('afasta as paradas quase no mesmo horário e mede o espaço de cada nome', () => {
  const close = route(...['09:00:00', '09:00:00', '09:01:00', '10:00:00'].map((plannedArrival) => stop({ plannedArrival })));
  const placed = placeStops({ from: 8 * 60, to: 12 * 60, ticks: [], step: 60, now: null }, close);
  expect(placed.map(({ stacked }) => stacked)).toEqual([0, 1, 2, 0]);
  expect(placed.map(({ room }) => Math.round(room))).toEqual([0, 0, 25, 50]);
});

it('só conta outro dia quando a rota passa da meia-noite', () => {
  const at = (...times: string[]) => timedStops(route(...times.map((plannedArrival) => stop({ plannedArrival })))).map(({ minutes }) => minutes);
  expect(at('23:55:00', '00:10:00', '00:50:00')).toEqual([1435, 1450, 1490]);
  expect(at('10:50:00', '10:40:00', '11:00:00')).toEqual([650, 640, 660]);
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
