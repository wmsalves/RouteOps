import type { Delivery, DeliveryStatus, Depot, Role, RoutePlan } from './api/types';

export function isBackOffice(role: Role): boolean {
  return role === 'ADMIN' || role === 'OPERATOR';
}

/**
 * Próximo status oferecido na tela. CREATED fica de fora porque só a criação de uma rota planeja uma entrega.
 */
export function nextDeliveryStatus(status: DeliveryStatus): DeliveryStatus | null {
  if (status === 'PLANNED') return 'IN_TRANSIT';
  if (status === 'IN_TRANSIT') return 'DELIVERED';
  return null;
}

export function isFinished(status: DeliveryStatus): boolean {
  return status === 'DELIVERED' || status === 'FAILED' || status === 'CANCELLED';
}

export function canRescheduleDelivery(delivery: Delivery): boolean {
  return delivery.status === 'FAILED' && !delivery.rescheduledAs;
}

export function canEditDelivery(delivery: Delivery): boolean {
  return delivery.status === 'CREATED';
}

export function canCancelDelivery(delivery: Delivery): boolean {
  return !isFinished(delivery.status);
}

export type VehicleKind = 'pickup' | 'truck' | 'van';

/** Só escolhe a ilustração: o cadastro guarda o modelo como texto livre, e o que não for reconhecido vira furgão. */
export function vehicleKind(model: string): VehicleKind {
  if (/strada|saveiro|montana|toro|hilux|s10|ranger|oroch|picape|pickup/i.test(model)) return 'pickup';
  if (/master|sprinter|daily|accelo|delivery|cargo|hr\b|bongo|caminh[aã]o/i.test(model)) return 'truck';
  return 'van';
}

export type RoutePlanAction = 'start' | 'complete' | 'cancel';

export function routePlanActions(plan: RoutePlan): RoutePlanAction[] {
  if (plan.status === 'PLANNED') return ['start', 'cancel'];
  if (plan.status === 'IN_PROGRESS') return ['complete'];
  return [];
}

/** Rota que o motorista deve ver primeiro: a que está em andamento ou, sem nenhuma, a próxima a iniciar. */
export function currentPlan(plans: RoutePlan[]): RoutePlan | null {
  const earliest = (status: RoutePlan['status']) => plans
    .filter((plan) => plan.status === status)
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))[0];
  return earliest('IN_PROGRESS') ?? earliest('PLANNED') ?? null;
}

export interface PlanGroup {
  title: string;
  icon: 'vehicles' | 'waiting' | 'done';
  plans: RoutePlan[];
}

/** Separa as rotas pelo que falta fazer nelas. As abertas vêm da data mais próxima; as encerradas, da mais recente. */
export function groupPlans(plans: RoutePlan[]): PlanGroup[] {
  const byDate = (a: RoutePlan, b: RoutePlan) => a.plannedDate.localeCompare(b.plannedDate);
  const groups: PlanGroup[] = [
    { title: 'Em andamento', icon: 'vehicles', plans: plans.filter((plan) => plan.status === 'IN_PROGRESS').sort(byDate) },
    { title: 'A iniciar', icon: 'waiting', plans: plans.filter((plan) => plan.status === 'PLANNED').sort(byDate) },
    {
      title: 'Encerradas',
      icon: 'done',
      plans: plans.filter((plan) => plan.status === 'COMPLETED' || plan.status === 'CANCELLED').sort((a, b) => byDate(b, a)),
    },
  ];
  return groups.filter((group) => group.plans.length > 0);
}

/** Caminho desenhado no mapa: sai do centro de distribuição e passa pelas entregas na ordem recebida. */
export function routeLine(depot: Depot, deliveries: Delivery[]): [number, number][] {
  if (deliveries.length === 0) return [];
  return [
    [depot.latitude, depot.longitude],
    ...deliveries.map((delivery): [number, number] => [delivery.deliveryLatitude, delivery.deliveryLongitude]),
  ];
}

/** Ordem da fila: urgentes primeiro, depois quem tem o limite mais cedo e quem espera há mais tempo. */
export function compareUrgency(a: Delivery, b: Delivery): number {
  return Number(b.priority === 'HIGH') - Number(a.priority === 'HIGH')
    || a.windowEnd.localeCompare(b.windowEnd) || a.createdAt.localeCompare(b.createdAt);
}

/** Tira o item de uma posição e o coloca em outra, deslocando os demais. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= items.length) return items;
  const moved = [...items];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}
