import { lazy, Suspense, useCallback, useState, type CSSProperties, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { DailyOverview, Delivery, RouteOverview } from '../api/types';
import { LoadError, useAction } from '../components/common';
import { RouteDialog } from '../components/RouteDialog';
import { formatLongDate, formatTime } from '../labels';
import {
  deliveredCount, districtOf, failedToReschedule, formatDelay, formatDelivered, freeTicks, layoutRoute, nextStopIndex, pendingCount, positionOf,
  routeDelay, routePulse, routePulseLabels, routesByDelay, stopState, stopStateLabels, timelineOf, type Canvas, type StopState, type Timeline,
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
      {/* Sem internet, as duas leituras falham juntas: um aviso só tenta as duas de novo. */}
      <LoadError loads={overview.error ? [overview, waiting] : []} />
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
            <Queue day={day} deliveries={waiting.data} error={overview.error ? null : waiting.error} reload={waiting.reload} />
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
  return `${formatDelivered(sum(deliveredCount), sum((route) => route.stops.length))}, ${sum(pendingCount)} por fazer`;
}

const percent = (value: number) => `${value}%`;

/** Mede a linha do tempo, para saber quais paradas se cobririam. */
function useCanvas() {
  const [canvas, setCanvas] = useState<Canvas>({ width: 1000, phone: false });
  const ref = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const measure = () => setCanvas({ width: element.clientWidth, phone: window.matchMedia('(max-width: 860px)').matches });
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    return () => resize.disconnect();
  }, []);
  return { canvas, ref };
}

function DayTimeline({ day, onOpen }: { day: DailyOverview; onOpen: (planId: string) => void }) {
  const timeline = timelineOf(day);
  const { canvas, ref } = useCanvas();
  const cancelled = day.routes.some((route) => route.stops.some((stop) => stop.status === 'CANCELLED'));
  return (
    <section className={`time${day.routes.length > ROOMY_ROUTES ? ' time-dense' : ''}`} aria-label="Rotas ao longo do dia"
             style={timeline ? { '--slots': (timeline.to - timeline.from) / timeline.step } as CSSProperties : undefined}>
      {timeline && <Hours timeline={timeline} canvas={canvas} canvasRef={ref} />}
      {routesByDelay(day).map((route) => (
        <RouteRow key={route.planId} route={route} now={day.now} timeline={timeline} canvas={canvas} onOpen={() => onOpen(route.planId)} />
      ))}
      <p className="time-legend">
        <span><Mark state="done" />Entregue</span>
        <span><Mark state="planned" />Por fazer</span>
        <span><Mark state="late" />Atrasada</span>
        <span><Mark state="failed" />Não entregue</span>
        {cancelled && <span><Mark state="cancelled" />Cancelada</span>}
      </p>
    </section>
  );
}

/** A forma muda junto com a cor, para ela não ser a única pista. */
function Mark({ state }: { state: StopState }) {
  return <i className={`time-mark ${state}`} aria-hidden="true">{state === 'failed' ? '×' : state === 'cancelled' && '–'}</i>;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Só para ver: cada linha já diz o horário das paradas ao leitor de tela. */
function Hours({ timeline, canvas, canvasRef }: { timeline: Timeline; canvas: Canvas; canvasRef: Ref<HTMLDivElement> }) {
  const { now } = timeline;
  return (
    <div className="time-axis" aria-hidden="true">
      <span className="time-name">Motorista</span>
      <div className="time-canvas" ref={canvasRef}>
        {freeTicks(timeline, canvas).map((tick) => (
          <span key={tick} style={{ left: percent(positionOf(timeline, tick)) }}>{pad((tick / 60) % 24)}<i>:00</i></span>
        ))}
        {now !== null && (
          <b style={{ '--now': percent(positionOf(timeline, now)) } as CSSProperties}>{pad(Math.floor(now / 60))}:{pad(now % 60)}</b>
        )}
      </div>
    </div>
  );
}

function RouteRow({ route, now, timeline, canvas, onOpen }: {
  route: RouteOverview; now: string | null; timeline: Timeline | null; canvas: Canvas; onOpen: () => void;
}) {
  const pulse = routePulse(route);
  const delay = routeDelay(route, now);
  const failed = failedToReschedule(route);
  const next = route.stops[nextStopIndex(route)];
  const { stops: placed, lanes, crowded } = timeline ? layoutRoute(timeline, route, canvas) : { stops: [], lanes: 0, crowded: false };
  const untimed = route.stops.filter((stop) => !stop.plannedArrival);
  const late = placed.find(({ stop }) => stopState(stop) === 'late');
  return (
    <button type="button" className={`time-row ${pulse}${crowded ? ' crowded' : ''}`} onClick={onOpen}>
      <span className="time-name">
        <strong title={route.driverName}>{route.driverName}</strong>
        <small className={pulse === 'late' ? 'time-late' : undefined}>{delay ? `${formatDelay(delay)} de atraso` : routePulseLabels[pulse]}</small>
        {failed > 0 && <small className="time-failed">{failed} para reagendar</small>}
        <small className="time-next">
          {next ? `Próxima: ${districtOf(next.address)}${next.plannedArrival ? `, ${formatTime(next.plannedArrival)}` : ''}`
            : formatDelivered(deliveredCount(route), route.stops.length)}
        </small>
      </span>
      <span className="time-canvas" style={{ '--lanes': lanes } as CSSProperties}>
        {placed.length > 1 && <span className="time-base" style={{ left: percent(placed[0].left), right: percent(100 - placed[placed.length - 1].left) }} />}
        {timeline?.now != null && late && delay && (
          <span className="time-delay" style={{ left: percent(late.left), right: percent(100 - positionOf(timeline, timeline.now)) }} />
        )}
        {placed.map(({ stop, left, lane, width, flip }) => {
          const state = stopState(stop);
          const arrival = formatTime(stop.plannedArrival!);
          const side: CSSProperties = flip ? { right: percent(100 - left) } : { left: percent(left) };
          return (
            <span key={stop.deliveryId} className={`time-stop${flip ? ' flip' : ''}`} title={`${stop.description}, ${stop.address}, ${arrival}. ${stopStateLabels[state]}`}
                  style={{ ...side, width: width ?? undefined, '--lane': lane } as CSSProperties}>
              <Mark state={state} />
              {width !== null && <span className="time-label" aria-hidden="true"><strong>{districtOf(stop.address)}</strong><small>{arrival}</small></span>}
              <span className="visually-hidden">{`. ${districtOf(stop.address)}, ${arrival}, ${stopStateLabels[state]}`}</span>
            </span>
          );
        })}
        {untimed.length > 0 && (
          <span className="time-untimed">
            <span>Sem horário previsto:</span>
            {untimed.map((stop) => {
              const state = stopState(stop);
              return (
                <span key={stop.deliveryId} title={`${stop.description}, ${stop.address}. ${stopStateLabels[state]}`}>
                  <Mark state={state} />{districtOf(stop.address)}<span className="visually-hidden">{`, ${stopStateLabels[state]}. `}</span>
                </span>
              );
            })}
          </span>
        )}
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
