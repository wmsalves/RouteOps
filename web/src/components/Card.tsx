import type { ReactNode } from 'react';

/** Seção com título; o conteúdo vem em faixas (`block` ou `row`), separadas por um fio. */
export function Card({ title, aside, className = '', children }: {
  title: string; aside?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <section className={`card ${className}`} aria-label={title}>
      <header><h2>{title}</h2>{aside}</header>
      {children}
    </section>
  );
}

export function RowText({ title, children }: { title: string; children: ReactNode }) {
  return <span className="row-text"><strong>{title}</strong><span className="muted small">{children}</span></span>;
}

export function ProgressTrack({ done, total }: { done: number; total: number }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="progress">
      <div className="track" aria-hidden="true"><div className="track-fill" style={{ width: `${percent}%` }} /></div>
      <strong>{percent}%</strong>
    </div>
  );
}
