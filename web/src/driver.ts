import { ApiError } from './api/client';
import type { Delivery, FailureReason } from './api/types';
import { describeError } from './components/common';
import { deliveryStatusLabels, failureReasonLabels } from './labels';

/** O que o motorista tentou registrar em uma parada. */
export interface StopAttempt { deliveryId: string; status: 'DELIVERED' | 'FAILED'; reason?: FailureReason }

/** Prazo de cada envio, e da leitura depois dele: sem limite, a internet muito lenta deixaria os botões travados. */
export const DRIVER_TIMEOUT_MS = 15_000;

/** Na rua, falta de rede é o erro mais comum. Não diz que nada foi registrado, porque só a resposta pode ter se perdido. */
export function describeDriverError(failure: unknown): string {
  if (failure instanceof ApiError && failure.status === 0) return 'Sem conexão. Tente de novo.';
  if (failure instanceof ApiError && failure.status === 408) {
    return 'A resposta demorou demais. Tente de novo: nada fica registrado duas vezes.';
  }
  if (failure instanceof ApiError && failure.status >= 500) return 'O sistema não respondeu. Tente de novo em instantes.';
  return describeError(failure);
}

/**
 * Aviso da parada que o motorista tentou encerrar, ou nulo enquanto ela está aberta. Usa a situação que veio da API:
 * a tentativa anterior pode ter sido registrada sem a resposta chegar, ou a operação pode ter encerrado antes.
 */
export function closedStopNotice(deliveries: Delivery[], attempt: StopAttempt | null): string | null {
  const delivery = deliveries.find(({ id }) => id === attempt?.deliveryId);
  if (!attempt || !delivery) return null;
  const { description, status, failureReason } = delivery;
  if (status === 'DELIVERED' && attempt.status === status) return `Entrega registrada: ${description}.`;
  if (status === 'FAILED' && attempt.status === status) {
    const recorded = failureReason ? ` (${failureReasonLabels[failureReason].toLowerCase()})` : '';
    if (failureReason === attempt.reason) return `Não entregue: ${description}${recorded}.`;
    return `Esta parada já estava encerrada como não entregue${recorded}: ${description}. O motivo que você escolheu não foi usado.`;
  }
  if (status === 'DELIVERED' || status === 'FAILED' || status === 'CANCELLED') {
    return `Esta parada já estava encerrada como ${deliveryStatusLabels[status].toLowerCase()}: ${description}.`;
  }
  return null;
}
