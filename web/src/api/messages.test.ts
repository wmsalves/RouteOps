import { expect, it } from 'vitest';
import { translateMessage } from './messages';

it('traduz mantendo os valores da mensagem', () => {
  expect(translateMessage('The load of 800 kg exceeds the vehicle capacity of 650 kg'))
    .toBe('A carga de 800 kg passa da capacidade do veículo, de 650 kg.');
});

it('mostra a mensagem original quando não há tradução', () => {
  expect(translateMessage('Something new')).toBe('Something new');
});
