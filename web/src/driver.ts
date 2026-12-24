import { ApiError } from './api/client';
import type { Delivery } from './api/types';
import { describeError } from './components/common';
import { deliveryStatusLabels, failureReasonLabels } from './labels';

/** O que o motorista tentou registrar em uma parada. */
export interface StopAttempt { deliveryId: string; status: 'DELIVERED' | 'FAILED' }

/** Na rua, falta de rede é o erro mais comum. Não diz que nada foi registrado, porque só a resposta pode ter se perdido. */
export function describeDriverError(failure: unknown): string {
  if (failure instanceof ApiError && failure.status === 0) return 'Sem conexão. Tente de novo.';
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
    return `Não entregue: ${description}${failureReason ? ` (${failureReasonLabels[failureReason].toLowerCase()})` : ''}.`;
  }
  if (status === 'DELIVERED' || status === 'FAILED' || status === 'CANCELLED') {
    return `Esta parada já estava encerrada como ${deliveryStatusLabels[status].toLowerCase()}: ${description}.`;
  }
  return null;
}
