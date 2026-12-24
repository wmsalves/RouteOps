import { describe, expect, it } from 'vitest';
import { ApiError } from './api/client';
import type { Tracking } from './api/types';
import { trackingFailure, trackingMessage, trackingStep } from './tracking';

const today = new Date(2026, 2, 10, 9, 0);

function tracking(values: Partial<Tracking>): Tracking {
  return {
    description: 'Livros', status: 'IN_TRANSIT', date: '2026-03-10', expectedFrom: '09:45:00', expectedUntil: '10:45:00',
    late: false, stopsBefore: 2, failureReason: null, newAttempt: false, finishedAt: null, ...values,
  };
}

describe('trackingMessage', () => {
  it('diz quando chega e quantas paradas faltam', () => {
    expect(trackingMessage(tracking({}), today)).toEqual({ title: 'Hoje, entre 09:45 e 10:45', detail: 'Faltam 2 paradas antes da sua.' });
    expect(trackingMessage(tracking({ stopsBefore: 1 }), today).detail).toBe('Falta 1 parada antes da sua.');
    expect(trackingMessage(tracking({ stopsBefore: 0 }), today).detail).toBe('A sua é a próxima parada.');
  });

  it('avisa o atraso sem esconder a previsão', () => {
    expect(trackingMessage(tracking({ late: true, stopsBefore: 0 }), today)).toEqual({
      title: 'Um pouco atrasada', detail: 'A previsão era hoje, entre 09:45 e 10:45. A sua é a próxima parada.',
    });
  });

  it('não promete data antes do planejamento nem hora sem previsão', () => {
    expect(trackingMessage(tracking({ status: 'CREATED', date: null, stopsBefore: null }), today).title).toBe('Recebemos o seu pedido');
    expect(trackingMessage(tracking({ status: 'PLANNED', date: '2026-03-11', expectedFrom: null, expectedUntil: null, stopsBefore: null }), today))
      .toEqual({ title: 'Amanhã', detail: 'O motorista ainda não saiu.' });
  });
});

it('tira do caminho a entrega que não chegou', () => {
  expect(trackingStep(tracking({}))).toBe(2);
  expect(trackingStep(tracking({ status: 'FAILED' }))).toBe(-1);
});

describe('trackingFailure', () => {
  it('separa o link inválido, que não adianta repetir, da falta de conexão e da falha do sistema', () => {
    expect(trackingFailure(new ApiError(404, 'x'))).toMatchObject({ title: 'Link inválido', retry: false });
    expect(trackingFailure(new ApiError(400, 'x'))).toEqual(trackingFailure(new ApiError(404, 'x')));
    expect(trackingFailure(new ApiError(0, 'x'))).toMatchObject({ title: 'Sem conexão', retry: true });
    expect(trackingFailure(new ApiError(502, 'O sistema não respondeu.')))
      .toEqual({ title: 'Não deu para abrir agora', detail: 'O sistema não respondeu.', retry: true });
  });
});
