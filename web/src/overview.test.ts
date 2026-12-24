import { describe, expect, it } from 'vitest';
import type { DailyOverview, Delivery, RouteOverview, RoutePlan, StopOverview } from './api/types';
import { alertsOf, describeMark, formatDelay, isUrgentStop, nextStopIndex, noArrivalsMessage, openRoute, planMarks, routePulse, upcomingArrivals } from './overview';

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

describe('noArrivalsMessage', () => {
  const late = stop({ late: true });
  const nothingExpected = 'Nenhuma chegada prevista para o resto do dia.';

  it('avisa quando tudo o que falta está atrasado', () => {
    expect(noArrivalsMessage(overview(route(stop({ status: 'DELIVERED' }), late), route(late)))).toBe('Todas as paradas restantes estão atrasadas.');
  });

  it('não fala em atraso sem paradas pendentes nem com uma pendente sem horário', () => {
    expect(noArrivalsMessage(overview())).toBe(nothingExpected);
    expect(noArrivalsMessage(overview(route(stop({ status: 'DELIVERED' }))))).toBe(nothingExpected);
    expect(noArrivalsMessage(overview(route(late, stop({ plannedArrival: null }))))).toBe(nothingExpected);
  });
});

describe('upcomingArrivals', () => {
  it('junta as rotas por horário, sem as paradas atrasadas ou encerradas', () => {
    const day = overview(
      route(stop({ deliveryId: 'tarde', plannedArrival: '15:00:00' }), stop({ deliveryId: 'atrasada', late: true, plannedArrival: '10:00:00' })),
      route(
        stop({ deliveryId: 'entregue', status: 'DELIVERED', plannedArrival: '08:00:00' }),
        stop({ deliveryId: 'cedo', plannedArrival: '12:30:00' }),
        stop({ deliveryId: 'sem horário', plannedArrival: null }),
      ),
    );
    expect(upcomingArrivals(day, 5).map(({ stop }) => stop.deliveryId)).toEqual(['cedo', 'tarde']);
    expect(upcomingArrivals(day, 1)).toHaveLength(1);
  });
});

describe('alertsOf', () => {
  it('avisa uma vez por rota atrasada, a partir da primeira parada', () => {
    const alerts = alertsOf(overview(route(
      stop({ status: 'DELIVERED' }), stop({ plannedArrival: '10:40:00', late: true }), stop({ plannedArrival: '11:00:00', late: true }),
    )));
    expect(alerts).toMatchObject([{ kind: 'late', stopIndex: 1, minutes: 40 }]);
  });

  it('para de avisar um insucesso já reagendado', () => {
    expect(alertsOf(overview(route(stop({ status: 'FAILED' }))))).toHaveLength(1);
    expect(alertsOf(overview(route(stop({ status: 'FAILED', rescheduled: true }))))).toHaveLength(0);
  });
});

it('formata atrasos longos em horas', () => {
  expect(formatDelay(40)).toBe('40 min');
  expect(formatDelay(120)).toBe('2 h');
  expect(formatDelay(135)).toBe('2 h 15 min');
});
