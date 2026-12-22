import { useRef, useState, type PointerEvent } from 'react';
import { continueStroke, SIGNATURE_HEIGHT, SIGNATURE_WIDTH, startStroke, type Point } from '../signature';

const VIEW_BOX = `0 0 ${SIGNATURE_WIDTH} ${SIGNATURE_HEIGHT}`;

export function SignatureImage({ path, name }: { path: string; name: string }) {
  return <svg className="signature" viewBox={VIEW_BOX} role="img" aria-label={`Assinatura de ${name}`}><path d={path} /></svg>;
}

/** Quadro para assinar com o dedo, a caneta ou o mouse. */
export function SignaturePad({ path, onChange }: { path: string; onChange: (change: (path: string) => string) => void }) {
  const pad = useRef<SVGSVGElement>(null);
  const [pointer, setPointer] = useState<number | null>(null);

  function pointAt(event: PointerEvent): Point {
    const box = pad.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * SIGNATURE_WIDTH,
      y: ((event.clientY - box.top) / box.height) * SIGNATURE_HEIGHT,
    };
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    // A palma da mão apoiada na tela conta como outro toque.
    if (pointer !== null || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPointer(event.pointerId);
    const point = pointAt(event);
    onChange((current) => startStroke(current, point));
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    const point = pointAt(event);
    onChange((current) => continueStroke(current, point));
  }

  function stop(event: PointerEvent) {
    if (event.pointerId === pointer) setPointer(null);
  }

  return (
    <div className="signature-pad">
      <div className="line">
        <span className="muted small">Assinatura (opcional)</span>
        {path && <button type="button" className="link" onClick={() => onChange(() => '')}>Limpar</button>}
      </div>
      <svg ref={pad} className="signature" viewBox={VIEW_BOX} role="img" aria-label="Quadro para assinar"
           onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}>
        <path d={path} />
      </svg>
    </div>
  );
}
