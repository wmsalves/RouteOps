import { ApiError } from './api/client';
import type { Tracking } from './api/types';
import { formatDay, formatMoment, formatTime } from './labels';

export const trackingSteps = ['Pedido recebido', 'Entrega planejada', 'A caminho', 'Entregue'];

/** Etapa atual, ou -1 quando a entrega saiu do caminho normal. */
export function trackingStep({ status }: Tracking): number {
  return ['CREATED', 'PLANNED', 'IN_TRANSIT', 'DELIVERED'].indexOf(status);
}

const failures: Record<NonNullable<Tracking['failureReason']>, string> = {
  RECIPIENT_ABSENT: 'Não havia ninguém para receber.',
  REFUSED: 'A entrega foi recusada no destino.',
  ADDRESS_NOT_FOUND: 'O endereço não foi encontrado.',
  OTHER: 'Não foi possível entregar.',
};

/** Escrito para quem espera a encomenda, sem os termos da operação. */
export function trackingMessage(tracking: Tracking, today = new Date()): { title: string; detail: string } {
  const { status, date, expectedFrom, expectedUntil, stopsBefore } = tracking;
  const finished = tracking.finishedAt ? formatMoment(tracking.finishedAt, today) : '';
  if (status === 'DELIVERED') return { title: 'Entregue', detail: finished };
  if (status === 'CANCELLED') return { title: 'Entrega cancelada', detail: 'Em caso de dúvida, fale com quem enviou.' };
  if (status === 'FAILED') {
    return { title: 'Não foi possível entregar', detail: `${failures[tracking.failureReason ?? 'OTHER']} Este link mostra a nova tentativa assim que ela for marcada.` };
  }
  if (!date) return { title: 'Recebemos o seu pedido', detail: 'A data aparece aqui quando a entrega for planejada.' };

  const range = expectedFrom && expectedUntil ? `, entre ${formatTime(expectedFrom)} e ${formatTime(expectedUntil)}` : '';
  const title = `${formatDay(date, today)}${range}`;
  if (tracking.late) return { title: 'Um pouco atrasada', detail: `A previsão era ${title.charAt(0).toLowerCase()}${title.slice(1)}. ${stopsText(stopsBefore)}`.trim() };
  return { title, detail: stopsText(stopsBefore) || 'O motorista ainda não saiu.' };
}

/** Só um link errado ou vencido não adianta tentar de novo: os outros problemas passam. */
export function trackingFailure(failure: Error): { title: string; detail: string; retry: boolean } {
  const status = failure instanceof ApiError ? failure.status : null;
  // 400: o endereço chegou corrompido, com caracteres que nenhum link tem.
  if (status === 404 || status === 400) {
    return { title: 'Link inválido', detail: 'Este link não existe ou já expirou. Peça um novo a quem enviou a encomenda.', retry: false };
  }
  if (status === 0) return { title: 'Sem conexão', detail: 'Confira a internet e tente de novo.', retry: true };
  return { title: 'Não deu para abrir agora', detail: failure.message, retry: true };
}

function stopsText(stopsBefore: number | null): string {
  if (stopsBefore === null) return '';
  if (stopsBefore === 0) return 'A sua é a próxima parada.';
  return stopsBefore === 1 ? 'Falta 1 parada antes da sua.' : `Faltam ${stopsBefore} paradas antes da sua.`;
}
