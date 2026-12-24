import { expect, it } from 'vitest';
import { translateMessage } from './messages';

it('traduz mantendo os valores da mensagem', () => {
  expect(translateMessage('The load of 800 kg exceeds the vehicle capacity of 650 kg'))
    .toBe('A carga de 800 kg passa da capacidade do veículo, de 650 kg.');
});

it('não deixa o resto da mensagem em inglês', () => {
  expect(translateMessage('Delivery status cannot transition from FAILED to FAILED'))
    .toBe('A situação desta entrega mudou. Atualize a página e tente de novo.');
  expect(translateMessage('Route plan status cannot transition from IN_PROGRESS to IN_PROGRESS'))
    .toBe('A situação desta rota mudou. Atualize a página e tente de novo.');
});

it('mostra a mensagem original quando não há tradução', () => {
  expect(translateMessage('Something new')).toBe('Something new');
});
