import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { DailyOverview, Delivery, RouteOverview } from '../api/types';
import { LoadError, useAction } from '../components/common';
import { RouteDialog } from '../components/RouteDialog';
import { formatLongDate, formatTime } from '../labels';
import {
  deliveredCount, districtOf, failedToReschedule, formatDelay, nextStopIndex, pendingCount, placeStops, positionOf, routeDelay, routePulse, routePulseLabels,
  routesByDelay, stopState, stopStateLabels, timelineOf, type Timeline,
} from '../overview';
import { compareUrgency } from '../rules';
import { useAsync, useInterval } from '../useAsync';

const DayMap = lazy(() => import('../components/DayMap'));

const REFRESH_INTERVAL_MS = 30_000;
const QUEUE_SHOWN = 7;
/** Com mais rotas que isto, as linhas ficam mais baixas para o dia caber na tela. */
const ROOMY_ROUTES = 8;

/** O dia em uma linha do tempo por motorista, e embaixo o que ainda não tem rota ao lado do mapa. */
export function DashboardPage() {
  const overview = useAsync(() => api.overview(), []);
  const waiting = useAsync(() => api.allWaitingDeliveries(), []);
  const [openPlanId, setOpenPlanId] = useState<string | null>(null);
  const action = useAction();

  const reload = () => Promise.all([overview.reload(), waiting.reload()]);
  useInterval(() => void reload(), REFRESH_INTERVAL_MS);

  async function reschedule(deliveryId: string) {
    await action.run(() => api.rescheduleDelivery(deliveryId));
    await reload();
  }

  const day = overview.data;
  const open = day?.routes.find((route) => route.planId === openPlanId);
  const hasRoutes = day !== null && day.routes.length > 0;
  return (
    <div className="time-page">
      <header className="page-header">
        <div className="page-title"><h1>Painel</h1>{day && <p className="muted">{formatLongDate(day.date)}</p>}</div>
        {hasRoutes && <p className="time-sum">{summaryOf(day)}</p>}
        {hasRoutes && <Link className="button primary plan-link" to="/planejar">Planejar rota</Link>}
      </header>
      <LoadError loads={[overview]} />
      {!day && overview.loading && <div className="card skeleton" aria-label="Carregando o painel" role="status" />}
      {day && (
        <>
          {hasRoutes ? <DayTimeline day={day} onOpen={setOpenPlanId} /> : (
            <section className="time empty-routes" aria-label="Rotas de hoje">
              <p>Nenhuma rota para hoje. Escolha as entregas, o motorista e o veículo para montar a primeira.</p>
              <Link className="button primary" to="/planejar">Planejar rota</Link>
            </section>
          )}
          <div className="time-bottom">
            <Queue day={day} deliveries={waiting.data} error={waiting.error} reload={waiting.reload} />
            <section className="time-map" aria-label="Mapa de hoje">
              <Suspense fallback={<div className="route-map day-map" />}><DayMap routes={day.routes} onOpen={setOpenPlanId} /></Suspense>
            </section>
          </div>
        </>
      )}
      {open && (
        <RouteDialog key={open.planId} route={open} busy={action.busy} error={action.error}
                     onReschedule={(id) => void reschedule(id)} onClose={() => setOpenPlanId(null)} />
      )}
    </div>
  );
}

function summaryOf({ routes }: DailyOverview): string {
  const sum = (count: (route: RouteOverview) => number) => routes.reduce((total, route) => total + count(route), 0);
  const delivered = sum(deliveredCount);
  return `${delivered} de ${sum((route) => route.stops.length)} ${delivered === 1 ? 'entregue' : 'entregues'}, ${sum(pendingCount)} por fazer`;
}

const percent = (value: number) => `${value}%`;

function DayTimeline({ day, onOpen }: { day: DailyOverview; onOpen: (planId: string) => void }) {
  const timeline = timelineOf(day);
  return (
    <section className={`time${day.routes.length > ROOMY_ROUTES ? ' time-dense' : ''}`} aria-label="Rotas ao longo do dia"
             style={timeline ? { '--slots': (timeline.to - timeline.from) / timeline.step } as CSSProperties : undefined}>
      {timeline && <Hours timeline={timeline} />}
      {routesByDelay(day).map((route) => (
        <RouteRow key={route.planId} route={route} now={day.now} timeline={timeline} onOpen={() => onOpen(route.planId)} />
      ))}
      {timeline && (
        <p className="time-legend">
          <span><i className="done" />Entregue</span>
          <span><i className="planned" />Por fazer</span>
          <span><i className="late" />Atrasada</span>
          <span><i className="failed">×</i>Não entregue</span>
        </p>
      )}
    </section>
  );
}

const pad = (value: number) => String(value).padStart(2, '0');

/** A hora de agora cobriria as horas vizinhas: `covered` some sempre, e `near` só quando a tela é estreita. */
function hourClass(timeline: Timeline, tick: number): string | undefined {
  if (timeline.now === null) return undefined;
  const distance = positionOf(timeline, timeline.now) - positionOf(timeline, tick);
  if (distance > -1.9 && distance < 6.5) return 'covered';
  return distance > -6 && distance < 13 ? 'near' : undefined;
}

/** Só para ver: cada linha já diz o horário das paradas ao leitor de tela. */
function Hours({ timeline }: { timeline: Timeline }) {
  const { now, ticks } = timeline;
  return (
    <div className="time-axis" aria-hidden="true">
      <span className="time-name">Motorista</span>
      <div className="time-canvas">
        {ticks.map((tick) => (
          <span key={tick} className={hourClass(timeline, tick)} style={{ left: percent(positionOf(timeline, tick)) }}>
            {pad((tick / 60) % 24)}<i>:00</i>
          </span>
        ))}
        {now !== null && (
          <b style={{ '--now': percent(positionOf(timeline, now)) } as CSSProperties}>{pad(Math.floor(now / 60))}:{pad(now % 60)}</b>
        )}
      </div>
    </div>
  );
}

function RouteRow({ route, now, timeline, onOpen }: {
  route: RouteOverview; now: string | null; timeline: Timeline | null; onOpen: () => void;
}) {
  const pulse = routePulse(route);
  const delay = routeDelay(route, now);
  const failed = failedToReschedule(route);
  const next = route.stops[nextStopIndex(route)];
  const placed = timeline ? placeStops(timeline, route) : [];
  const late = placed.find(({ stop }) => stopState(stop) === 'late');
  return (
    <button type="button" className={`time-row ${pulse}`} onClick={onOpen}>
      <span className="time-name">
        <strong title={route.driverName}>{route.driverName}</strong>
        <small className={pulse === 'late' ? 'time-late' : undefined}>{delay ? `${formatDelay(delay)} de atraso` : routePulseLabels[pulse]}</small>
        {failed > 0 && <small className="time-failed">{failed} para reagendar</small>}
        <small className="time-next">
          {next ? `Próxima: ${districtOf(next.address)}${next.plannedArrival ? `, ${formatTime(next.plannedArrival)}` : ''}`
            : `${deliveredCount(route)} de ${route.stops.length} entregues`}
        </small>
      </span>
      <span className="time-canvas">
        {placed.length === 0 && <span className="time-unplaced">Sem horários previstos</span>}
        {placed.length > 1 && <span className="time-base" style={{ left: percent(placed[0].left), right: percent(100 - placed[placed.length - 1].left) }} />}
        {timeline?.now != null && late && delay && (
          <span className="time-delay" style={{ left: percent(late.left), right: percent(100 - positionOf(timeline, timeline.now)) }} />
        )}
        {placed.map(({ stop, left, room, stacked }) => {
          const state = stopState(stop);
          const arrival = formatTime(stop.plannedArrival!);
          return (
            <span key={stop.deliveryId} className={`time-stop ${state}`} title={`${stop.description}, ${stop.address}, ${arrival}. ${stopStateLabels[state]}`}
                  style={{ left: percent(left), width: percent(room), '--stacked': stacked } as CSSProperties}>
              <i aria-hidden="true">{state === 'failed' && '×'}</i>
              <span className="time-label" aria-hidden="true"><strong>{districtOf(stop.address)}</strong><small>{arrival}</small></span>
              <span className="visually-hidden">{`. ${districtOf(stop.address)}, ${arrival}, ${stopStateLabels[state]}`}</span>
            </span>
          );
        })}
        {timeline?.now != null && <span className="time-now" style={{ left: percent(positionOf(timeline, timeline.now)) }} />}
      </span>
    </button>
  );
}

function Queue({ day, deliveries, error, reload }: {
  day: DailyOverview; deliveries: Delivery[] | null; error: string | null; reload: () => Promise<boolean>;
}) {
  const { now, waitingDeliveries: count, urgentWaitingDeliveries: urgent } = day;
  const shown = [...(deliveries ?? [])].sort(compareUrgency).slice(0, QUEUE_SHOWN);
  return (
    <section className="time-queue" aria-labelledby="queue-title">
      <header>
        <h2 id="queue-title">Sem rota</h2>
        {count > 0 && (
          <p className="muted">
            {count} {count === 1 ? 'entrega' : 'entregas'}{urgent > 0 && `, ${urgent} ${urgent === 1 ? 'urgente' : 'urgentes'}`}
          </p>
        )}
      </header>
      <LoadError loads={[{ error, reload }]} />
      {count === 0 && <p className="muted">Todas as entregas já têm rota.</p>}
      {count > 0 && (
        <>
          <ol>
            {shown.map((delivery) => {
              const limit = formatTime(delivery.windowEnd);
              const overdue = now !== null && limit < formatTime(now);
              return (
                <li key={delivery.id}>
                  <span className="row-text"><strong>{delivery.description}</strong><span className="muted small">{delivery.deliveryAddress}</span></span>
                  {delivery.priority === 'HIGH' && <span className="tag-urgent">Urgente</span>}
                  <span className={overdue ? 'time-late' : undefined}>{overdue ? `venceu às ${limit}` : `até ${limit}`}</span>
                </li>
              );
            })}
          </ol>
          <Link to="/planejar">{count === 1 ? 'Planejar a entrega' : `Planejar as ${count}`}</Link>
        </>
      )}
    </section>
  );
}
