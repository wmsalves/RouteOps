import { describe, expect, it } from 'vitest';
import type { Delivery, RoutePlan } from './api/types';
import { moveItem, nextDeliveryStatus, routeLine, routePlanActions } from './rules';

const plan = (status: RoutePlan['status']) => ({ status }) as RoutePlan;

describe('nextDeliveryStatus', () => {
  it('não oferece planejar direto, porque isso impediria a entrega de entrar em um plano', () => {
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

describe('routeLine', () => {
  it('liga coleta e destino de cada entrega na ordem das paradas', () => {
    const delivery = (pickup: number, dropoff: number) => ({
      pickupLatitude: pickup, pickupLongitude: pickup, deliveryLatitude: dropoff, deliveryLongitude: dropoff,
    }) as Delivery;

    expect(routeLine([delivery(1, 2), delivery(3, 4)])).toEqual([[1, 1], [2, 2], [3, 3], [4, 4]]);
    expect(routeLine([])).toEqual([]);
  });
});

describe('moveItem', () => {
  it('troca a posição das paradas', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
  });

  it('mantém a lista nas extremidades', () => {
    const items = ['a', 'b'];
    expect(moveItem(items, 0, -1)).toBe(items);
    expect(moveItem(items, 1, 1)).toBe(items);
  });
});
