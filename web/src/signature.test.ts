import { describe, expect, it } from 'vitest';
import { continueStroke, startStroke } from './signature';

describe('assinatura', () => {
  it('junta os traços em um caminho e arredonda os pontos', () => {
    const first = continueStroke(startStroke('', { x: 10.4, y: 20.6 }), { x: 30, y: 40 });
    expect(startStroke(first, { x: 50, y: 50 })).toBe('M10 21L10 21L30 40M50 50L50 50');
  });

  it('ignora pontos muito próximos e prende ao quadro os que saem dele', () => {
    const start = startStroke('', { x: 10, y: 10 });
    expect(continueStroke(start, { x: 11, y: 11 })).toBe(start);
    expect(continueStroke(start, { x: 400, y: -5 })).toBe(`${start}L300 0`);
  });

  it('para no limite que a API aceita', () => {
    let path = startStroke('', { x: 100, y: 100 });
    for (let index = 0; index < 2000; index++) path = continueStroke(path, { x: 100 + (index % 2) * 50, y: 100 });
    expect(path.length).toBeLessThanOrEqual(8000);
    expect(path).toMatch(/L\d+ \d+$/);
  });
});
