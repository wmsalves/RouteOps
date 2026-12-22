import { describe, expect, it } from 'vitest';
import type { DailyOverview, RouteOverview, StopOverview } from './api/types';
import { alertsOf, countStops, formatDelay, stopPositions, timeScale } from './overview';

const stop = (values: Partial<StopOverview>): StopOverview => ({
  deliveryId: 'id', description: 'Entrega', address: 'Endereço', plannedArrival: '09:00:00', status: 'IN_TRANSIT',
  late: false, failureReason: null, rescheduled: false, ...values,
});
const route = (...stops: StopOverview[]) => ({ planId: 'plano', driverName: 'Ana', stops }) as RouteOverview;
const overview = (...routes: RouteOverview[]): DailyOverview =>
  ({ date: '2026-12-21', now: '11:20:00', routes, waitingDeliveries: 0, urgentWaitingDeliveries: 0 });

describe('countStops', () => {
  it('conta uma entrega atrasada só como atrasada', () => {
    const counts = countStops([route(stop({ late: true }), stop({}), stop({ status: 'DELIVERED' }))]);
    expect(counts).toMatchObject({ late: 1, transit: 1, done: 1 });
  });
});

describe('timeScale', () => {
  it('cobre o horário comercial e cresce com as paradas', () => {
    expect(timeScale(overview())).toEqual({ start: 420, end: 1080 });
    expect(timeScale(overview(route(stop({ plannedArrival: '05:30:00' }), stop({ plannedArrival: '20:50:00' })))))
      .toEqual({ start: 300, end: 1320 });
  });
});

describe('stopPositions', () => {
  const scale = { start: 420, end: 1080 };

  it('afasta paradas próximas sem trocar a ordem', () => {
    const positions = stopPositions([stop({}), stop({ plannedArrival: '09:05:00' }), stop({ plannedArrival: '09:10:00' })], scale);
    expect(positions[1] - positions[0]).toBeCloseTo(2.9);
    expect(positions[2] - positions[1]).toBeCloseTo(2.9);
  });

  it('cabe na linha mesmo com muitas paradas no fim do dia ou sem horário', () => {
    for (const plannedArrival of ['17:59:00', null]) {
      const positions = stopPositions(Array.from({ length: 50 }, () => stop({ plannedArrival })), scale);
      expect(Math.min(...positions)).toBeGreaterThanOrEqual(1.99);
      expect(Math.max(...positions)).toBeLessThanOrEqual(98.01);
      positions.slice(1).forEach((position, index) => expect(position).toBeGreaterThan(positions[index]));
    }
  });
});

describe('alertsOf', () => {
  it('avisa uma vez por rota atrasada, a partir da primeira parada', () => {
    const alerts = alertsOf(overview(route(
      stop({ status: 'DELIVERED' }), stop({ plannedArrival: '10:40:00', late: true }), stop({ plannedArrival: '11:00:00', late: true }),
    )));
    expect(alerts).toMatchObject([{ kind: 'late', stopIndex: 1, minutes: 40, others: 1 }]);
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
