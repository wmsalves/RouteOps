/** Quadro em que a API guarda a assinatura. */
export const SIGNATURE_WIDTH = 300;
export const SIGNATURE_HEIGHT = 120;
const MAX_LENGTH = 8000;
/** Pontos mais próximos que isto não mudam o desenho, só o tamanho dele. */
const MIN_DISTANCE = 3;

export interface Point { x: number; y: number }

function step(command: 'M' | 'L', { x, y }: Point): string {
  const inside = (value: number, limit: number) => Math.round(Math.min(Math.max(value, 0), limit));
  return `${command}${inside(x, SIGNATURE_WIDTH)} ${inside(y, SIGNATURE_HEIGHT)}`;
}

function append(path: string, addition: string): string {
  return path.length + addition.length > MAX_LENGTH ? path : path + addition;
}

/** Começa um traço. O passo repetido faz um toque sem movimento aparecer como um ponto. */
export function startStroke(path: string, point: Point): string {
  return append(path, step('M', point) + step('L', point));
}

export function continueStroke(path: string, point: Point): string {
  const [x, y] = path.slice(path.lastIndexOf('L') + 1).split(' ').map(Number);
  return Math.hypot(point.x - x, point.y - y) < MIN_DISTANCE ? path : append(path, step('L', point));
}
