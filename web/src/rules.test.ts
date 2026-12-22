import { describe, expect, it } from 'vitest';
import type { Delivery, Depot, RoutePlan } from './api/types';
import {
  canCancelDelivery, canEditDelivery, canRescheduleDelivery, compareUrgency, moveItem, nextDeliveryStatus, routeLine, routePlanActions, vehicleKind,
} from './rules';

const plan = (status: RoutePlan['status']) => ({ status }) as RoutePlan;

describe('nextDeliveryStatus', () => {
  it('não oferece planejar direto, porque só uma rota planeja uma entrega', () => {
    expect(nextDeliveryStatus('CREATED')).toBeNull();
  });

  it('avança até a entrega e para nos status finais', () => {
    expect(nextDeliveryStatus('PLANNED')).toBe('IN_TRANSIT');
    expect(nextDeliveryStatus('IN_TRANSIT')).toBe('DELIVERED');
    expect(nextDeliveryStatus('DELIVERED')).toBeNull();
    expect(nextDeliveryStatus('CANCELLED')).toBeNull();
  });
});

describe('routePlanActions', () => {
  it('só deixa quem gerencia cancelar', () => {
    expect(routePlanActions(plan('PLANNED'), 'OPERATOR')).toEqual(['start', 'cancel']);
    expect(routePlanActions(plan('PLANNED'), 'DRIVER')).toEqual(['start']);
  });

  it('segue o ciclo de vida do plano', () => {
    expect(routePlanActions(plan('IN_PROGRESS'), 'DRIVER')).toEqual(['complete']);
    expect(routePlanActions(plan('COMPLETED'), 'ADMIN')).toEqual([]);
    expect(routePlanActions(plan('CANCELLED'), 'ADMIN')).toEqual([]);
  });
});

describe('ações de uma entrega', () => {
  const delivery = (status: Delivery['status'], rescheduledAs: string | null = null) => ({ status, rescheduledAs }) as Delivery;

  it('só edita enquanto a entrega espera uma rota', () => {
    expect(canEditDelivery(delivery('CREATED'))).toBe(true);
    expect(canEditDelivery(delivery('PLANNED'))).toBe(false);
  });

  it('reagenda um insucesso uma única vez', () => {
    expect(canRescheduleDelivery(delivery('FAILED'))).toBe(true);
    expect(canRescheduleDelivery(delivery('FAILED', 'outra'))).toBe(false);
    expect(canRescheduleDelivery(delivery('DELIVERED'))).toBe(false);
  });

  it('não cancela uma entrega encerrada', () => {
    expect(canCancelDelivery(delivery('IN_TRANSIT'))).toBe(true);
    expect(canCancelDelivery(delivery('FAILED'))).toBe(false);
  });
});

it('põe as urgentes no começo da fila e desempata pelo limite', () => {
  const delivery = (id: string, priority: Delivery['priority'], windowEnd: string) =>
    ({ id, priority, windowEnd, createdAt: '2026-12-21T10:00:00Z' }) as Delivery;
  const queue = [delivery('a', 'LOW', '09:00:00'), delivery('b', 'HIGH', '11:00:00'), delivery('c', 'HIGH', '10:00:00')];
  expect(queue.sort(compareUrgency).map(({ id }) => id)).toEqual(['c', 'b', 'a']);
});

describe('routeLine', () => {
  const depot = { name: 'CD', latitude: 0, longitude: 0 } as Depot;
  const delivery = (at: number) => ({ deliveryLatitude: at, deliveryLongitude: at }) as Delivery;

  it('sai do centro de distribuição e segue a ordem das paradas', () => {
    expect(routeLine(depot, [delivery(2), delivery(1)])).toEqual([[0, 0], [2, 2], [1, 1]]);
  });

  it('não desenha nada sem paradas', () => {
    expect(routeLine(depot, [])).toEqual([]);
  });
});

describe('moveItem', () => {
  it('desloca as demais paradas ao mover para longe', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
  });

  it('mantém a lista nas extremidades', () => {
    const items = ['a', 'b'];
    expect(moveItem(items, 0, -1)).toBe(items);
    expect(moveItem(items, 1, 2)).toBe(items);
  });
});

it('escolhe a ilustração pelo modelo do veículo', () => {
  expect(vehicleKind('Fiat Strada')).toBe('pickup');
  expect(vehicleKind('Renault Master')).toBe('truck');
  expect(vehicleKind('Fiat Fiorino')).toBe('van');
  expect(vehicleKind('Modelo novo')).toBe('van');
});
