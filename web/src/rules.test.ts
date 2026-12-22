import { describe, expect, it } from 'vitest';
import type { Delivery, Depot, RoutePlan } from './api/types';
import {
  canCancelDelivery, canEditDelivery, canRescheduleDelivery, compareUrgency, currentPlan, groupPlans, moveItem,
  routeLine, routePlanActions, vehicleKind,
} from './rules';
import { formatDay, formatMoment, initials } from './labels';

const plan = (status: RoutePlan['status']) => ({ status }) as RoutePlan;

describe('routePlanActions', () => {
  it('segue o ciclo de vida do plano', () => {
    expect(routePlanActions(plan('PLANNED'))).toEqual(['start', 'cancel']);
    expect(routePlanActions(plan('IN_PROGRESS'))).toEqual(['complete']);
    expect(routePlanActions(plan('COMPLETED'))).toEqual([]);
    expect(routePlanActions(plan('CANCELLED'))).toEqual([]);
  });
});

describe('currentPlan', () => {
  const dated = (status: RoutePlan['status'], plannedDate: string) => ({ status, plannedDate }) as RoutePlan;

  it('mostra a rota em andamento antes de qualquer outra', () => {
    const running = dated('IN_PROGRESS', '2026-03-11');
    expect(currentPlan([dated('PLANNED', '2026-03-10'), running])).toBe(running);
  });

  it('sem rota em andamento, mostra a próxima a iniciar', () => {
    const next = dated('PLANNED', '2026-03-11');
    expect(currentPlan([dated('PLANNED', '2026-03-12'), next, dated('COMPLETED', '2026-03-10')])).toBe(next);
    expect(currentPlan([dated('COMPLETED', '2026-03-10'), dated('CANCELLED', '2026-03-11')])).toBeNull();
  });
});

describe('groupPlans', () => {
  const dated = (status: RoutePlan['status'], plannedDate: string) => ({ status, plannedDate }) as RoutePlan;

  it('separa pelo que falta fazer, com as abertas mais próximas e as encerradas mais recentes primeiro', () => {
    const groups = groupPlans([
      dated('COMPLETED', '2026-03-08'), dated('PLANNED', '2026-03-12'), dated('CANCELLED', '2026-03-09'),
      dated('PLANNED', '2026-03-11'), dated('IN_PROGRESS', '2026-03-10'),
    ]);
    expect(groups.map((group) => [group.title, group.plans.map((item) => item.plannedDate)])).toEqual([
      ['Em andamento', ['2026-03-10']],
      ['A iniciar', ['2026-03-11', '2026-03-12']],
      ['Encerradas', ['2026-03-09', '2026-03-08']],
    ]);
  });

  it('não mostra grupo vazio', () => {
    expect(groupPlans([])).toEqual([]);
  });
});

describe('initials', () => {
  it('usa o primeiro e o último nome', () => {
    expect(['Marina Duarte', 'João da Silva', ' ana '].map(initials)).toEqual(['MD', 'JS', 'A']);
  });
});

describe('formatMoment', () => {
  it('junta o dia e a hora do navegador', () => {
    const today = new Date(2026, 2, 10, 18, 0);
    expect(formatMoment(new Date(2026, 2, 10, 14, 5).toISOString(), today)).toBe('Hoje às 14:05');
    expect(formatMoment(new Date(2026, 2, 1, 9, 30).toISOString(), today)).toBe('01/03/2026 às 09:30');
  });
});

describe('formatDay', () => {
  it('usa o nome do dia só para os vizinhos de hoje, inclusive na virada do mês', () => {
    const today = new Date(2026, 2, 31, 23, 30);
    expect(['2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02'].map((day) => formatDay(day, today)))
      .toEqual(['Ontem', 'Hoje', 'Amanhã', '02/04/2026']);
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
