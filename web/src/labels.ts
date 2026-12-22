import type { DeliveryPriority, DeliveryStatus, FailureReason, Role, RoutePlanStatus } from './api/types';

export const deliveryStatusLabels: Record<DeliveryStatus, string> = {
  CREATED: 'Sem rota',
  PLANNED: 'Planejada',
  IN_TRANSIT: 'Em trânsito',
  DELIVERED: 'Entregue',
  FAILED: 'Insucesso',
  CANCELLED: 'Cancelada',
};

export const priorityLabels: Record<DeliveryPriority, string> = {
  LOW: 'Baixa',
  NORMAL: 'Normal',
  HIGH: 'Urgente',
};

export const failureReasonLabels: Record<FailureReason, string> = {
  RECIPIENT_ABSENT: 'Destinatário ausente',
  REFUSED: 'Entrega recusada',
  ADDRESS_NOT_FOUND: 'Endereço não encontrado',
  OTHER: 'Outro motivo',
};

export const routePlanStatusLabels: Record<RoutePlanStatus, string> = {
  PLANNED: 'A iniciar',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluída',
  CANCELLED: 'Cancelada',
};

export const roleLabels: Record<Role, string> = {
  ADMIN: 'Administrador',
  OPERATOR: 'Operador',
  DRIVER: 'Motorista',
};

/** Primeira letra do primeiro e do último nome. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words[words.length - 1] : ''].map((word) => word.charAt(0).toUpperCase()).join('');
}

export function formatKm(distanceKm: number): string {
  return `${distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

export function formatKg(weightKg: number): string {
  return `${weightKg.toLocaleString('pt-BR')} kg`;
}

/** "08:05:00" vira "08:05". */
export function formatTime(time: string): string {
  return time.slice(0, 5);
}

/** Hora no fuso do navegador. */
export function formatClock(instant: string): string {
  return new Date(instant).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** "Hoje às 14:20", no fuso do navegador. */
export function formatMoment(instant: string, today = new Date()): string {
  return `${formatDay(toIsoDate(new Date(instant)), today)} às ${formatClock(instant)}`;
}

/** Data no fuso do navegador, no formato que a API usa. */
export function toIsoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatLongDate(isoDate: string): string {
  const text = new Date(`${isoDate}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/** "Hoje", "Amanhã" ou "Ontem" quando couber, porque é assim que a operação fala das rotas. */
export function formatDay(isoDate: string, today = new Date()): string {
  const day = (offset: number) => toIsoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));
  if (isoDate === day(0)) return 'Hoje';
  if (isoDate === day(1)) return 'Amanhã';
  if (isoDate === day(-1)) return 'Ontem';
  return formatDate(isoDate);
}
