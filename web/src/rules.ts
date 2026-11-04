import type { Delivery, DeliveryStatus, Role, RoutePlan } from './api/types';

export function isBackOffice(role: Role): boolean {
  return role === 'ADMIN' || role === 'OPERATOR';
}

/**
 * Próximo status oferecido na tela. CREATED fica de fora de propósito: uma entrega só deve ser
 * planejada por um plano de rota, porque a API não deixa uma entrega já PLANNED entrar em um plano.
 */
export function nextDeliveryStatus(status: DeliveryStatus): DeliveryStatus | null {
  if (status === 'PLANNED') return 'IN_TRANSIT';
  if (status === 'IN_TRANSIT') return 'DELIVERED';
  return null;
}

export function canEditDelivery(delivery: Delivery): boolean {
  return delivery.status === 'CREATED' || delivery.status === 'PLANNED';
}

export function canCancelDelivery(delivery: Delivery): boolean {
  return delivery.status !== 'DELIVERED' && delivery.status !== 'CANCELLED';
}

export type RoutePlanAction = 'start' | 'complete' | 'cancel';

export function routePlanActions(plan: RoutePlan, role: Role): RoutePlanAction[] {
  if (plan.status === 'PLANNED') return isBackOffice(role) ? ['start', 'cancel'] : ['start'];
  if (plan.status === 'IN_PROGRESS') return ['complete'];
  return [];
}

/** Caminho desenhado no mapa: cada entrega vai da coleta ao destino antes de seguir para a próxima. */
export function routeLine(deliveries: Delivery[]): [number, number][] {
  return deliveries.flatMap((delivery): [number, number][] => [
    [delivery.pickupLatitude, delivery.pickupLongitude],
    [delivery.deliveryLatitude, delivery.deliveryLongitude],
  ]);
}

export function moveItem<T>(items: T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset;
  if (target < 0 || target >= items.length) return items;
  const moved = [...items];
  [moved[index], moved[target]] = [moved[target], moved[index]];
  return moved;
}
