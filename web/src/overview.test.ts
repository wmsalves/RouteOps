import { describe, expect, it } from 'vitest';
import type { DailyOverview, RouteOverview, StopOverview } from './api/types';
import { alertsOf, featuredRoute, formatDelay, routePulse } from './overview';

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

describe('featuredRoute', () => {
  const running = (planId: string, ...stops: StopOverview[]): RouteOverview => ({ ...route(...stops), planId, status: 'IN_PROGRESS' });

  it('escolhe a próxima chegada, sem contar rotas atrasadas ou encerradas', () => {
    const day = overview(
      running('tarde', stop({ plannedArrival: '15:00:00' })),
      running('cedo', stop({ status: 'DELIVERED', plannedArrival: '08:00:00' }), stop({ plannedArrival: '12:30:00' })),
      running('atrasada', stop({ late: true, plannedArrival: '10:00:00' })),
      running('encerrada', stop({ status: 'DELIVERED' })),
    );
    expect(featuredRoute(day)?.planId).toBe('cedo');
  });

  it('não escolhe nenhuma quando não há chegada prevista', () => {
    expect(featuredRoute(overview(running('sem horário', stop({ plannedArrival: null }))))).toBeNull();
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
