import type { DeliveryPriority, DeliveryStatus, Role, RoutePlanStatus } from './api/types';

export const deliveryStatusLabels: Record<DeliveryStatus, string> = {
  CREATED: 'Criada',
  PLANNED: 'Planejada',
  IN_TRANSIT: 'Em trânsito',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelada',
};

export const priorityLabels: Record<DeliveryPriority, string> = {
  LOW: 'Baixa',
  NORMAL: 'Normal',
  HIGH: 'Alta',
};

export const routePlanStatusLabels: Record<RoutePlanStatus, string> = {
  PLANNED: 'Planejado',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
};

export const roleLabels: Record<Role, string> = {
  ADMIN: 'Administrador',
  OPERATOR: 'Operador',
  DRIVER: 'Motorista',
};

export function formatKm(distanceKm: number): string {
  return `${distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}
