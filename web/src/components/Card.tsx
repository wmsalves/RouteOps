import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/** Cartão com ícone e título; o conteúdo vem em faixas (`block` ou `row`), separadas por um fio. */
export function Card({ icon, title, aside, className = '', children }: {
  icon: IconName; title: string; aside?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <section className={`card ${className}`} aria-label={title}>
      <header><span className="tile"><Icon name={icon} /></span><h2>{title}</h2>{aside}</header>
      {children}
    </section>
  );
}

export function RowText({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <>
      <span className={`tile tile-${icon}`}><Icon name={icon} /></span>
      <span className="row-text"><strong>{title}</strong><span className="muted small">{children}</span></span>
    </>
  );
}

export function ProgressTrack({ done, total }: { done: number; total: number }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="day-progress">
      <div className="track" aria-hidden="true"><div className="track-fill" style={{ width: `${percent}%` }} /></div>
      <strong className="figure">{percent}%</strong>
    </div>
  );
}
