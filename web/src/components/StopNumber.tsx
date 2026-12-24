import { stopStateLabels, type StopMark, type StopState } from '../overview';
import { Icon, type IconName } from './Icon';

const stateIcons: Partial<Record<StopState, IconName>> = { done: 'done', late: 'late', failed: 'failed' };

/** Número de uma parada. O ícone repete o que a cor diz; o texto fica por conta da linha em volta. */
export function StopNumber({ position, mark, urgent = false }: { position: number; mark?: StopMark; urgent?: boolean }) {
  const icon = mark && stateIcons[mark.state];
  return (
    <span className={`stop-number${urgent ? ' urgent' : ''}${mark ? ` stop-${mark.state}` : ''}${mark?.next ? ' stop-next' : ''}`}>
      {position}
      {icon && <span className="stop-mark"><Icon name={icon} size={14} /></span>}
      {mark?.next && <span className="stop-mark stop-mark-next"><Icon name="navigate" size={12} /></span>}
    </span>
  );
}

/** O mesmo selo de atraso em todas as telas. */
export function LatePill() {
  return <span className="pill pill-late"><Icon name="late" size={14} />{stopStateLabels.late}</span>;
}

/** Atrasada, a parada urgente troca o amarelo do número pela cor do atraso: a etiqueta mantém o aviso. */
export function StopPills({ mark, urgent = false }: { mark?: StopMark; urgent?: boolean }) {
  const late = mark?.state === 'late';
  if (!mark || (!late && !mark.next && !urgent)) return null;
  return (
    <span className="stop-pills">
      {mark.next && <span className="pill pill-next"><Icon name="navigate" size={14} />Próxima</span>}
      {urgent && <span className="tag-urgent">Urgente</span>}
      {late && <LatePill />}
    </span>
  );
}
