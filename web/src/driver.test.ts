import { describe, expect, it } from 'vitest';
import { ApiError } from './api/client';
import type { Delivery } from './api/types';
import { closedStopNotice, describeDriverError } from './driver';

describe('closedStopNotice', () => {
  const stop = (status: Delivery['status'], failureReason: Delivery['failureReason'] = null) =>
    [{ id: 'a', description: 'Vaso', status, failureReason }] as Delivery[];

  it('confirma o que foi registrado', () => {
    expect(closedStopNotice(stop('DELIVERED'), { deliveryId: 'a', status: 'DELIVERED' })).toBe('Entrega registrada: Vaso.');
    expect(closedStopNotice(stop('FAILED', 'RECIPIENT_ABSENT'), { deliveryId: 'a', status: 'FAILED', reason: 'RECIPIENT_ABSENT' }))
      .toBe('Não entregue: Vaso (destinatário ausente).');
  });

  it('não confirma o que o motorista pediu quando a parada foi encerrada de outro jeito', () => {
    expect(closedStopNotice(stop('FAILED', 'REFUSED'), { deliveryId: 'a', status: 'DELIVERED' }))
      .toBe('Esta parada já estava encerrada como insucesso: Vaso.');
    expect(closedStopNotice(stop('CANCELLED'), { deliveryId: 'a', status: 'FAILED' }))
      .toBe('Esta parada já estava encerrada como cancelada: Vaso.');
  });

  it('avisa quando o motivo registrado não é o que o motorista escolheu', () => {
    expect(closedStopNotice(stop('FAILED', 'RECIPIENT_ABSENT'), { deliveryId: 'a', status: 'FAILED', reason: 'REFUSED' }))
      .toBe('Esta parada já estava encerrada como não entregue (destinatário ausente): Vaso. O motivo que você escolheu não foi usado.');
    expect(closedStopNotice(stop('FAILED'), { deliveryId: 'a', status: 'FAILED', reason: 'REFUSED' }))
      .toBe('Esta parada já estava encerrada como não entregue: Vaso. O motivo que você escolheu não foi usado.');
  });

  it('fica em silêncio com a parada aberta ou sem tentativa', () => {
    expect(closedStopNotice(stop('IN_TRANSIT'), { deliveryId: 'a', status: 'DELIVERED' })).toBeNull();
    expect(closedStopNotice(stop('DELIVERED'), null)).toBeNull();
  });
});

it('explica os erros sem termos técnicos e mantém os da API', () => {
  expect(describeDriverError(new ApiError(0, 'Não foi possível falar com a API'))).toBe('Sem conexão. Tente de novo.');
  expect(describeDriverError(new ApiError(408, 'A API demorou demais para responder')))
    .toBe('A resposta demorou demais. Tente de novo: nada fica registrado duas vezes.');
  expect(describeDriverError(new ApiError(502, 'Bad gateway'))).toBe('O sistema não respondeu. Tente de novo em instantes.');
  expect(describeDriverError(new ApiError(409, 'Encerre todas as entregas'))).toBe('Encerre todas as entregas');
});
