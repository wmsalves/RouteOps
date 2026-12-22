import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { DailyOverview, RouteOverview } from '../api/types';
import { ErrorMessage, PageHeader, useAction } from '../components/common';
import { Icon } from '../components/Icon';
import { failureReasonLabels, formatKg, formatKm, formatLongDate, formatTime, priorityLabels } from '../labels';
import {
  alertsOf, countStops, formatDelay, minutesOf, positionOf, stopPositions, stopState, stopStateLabels, timeScale,
  type Alert, type StopState,
} from '../overview';
import { compareUrgency } from '../rules';
import { useAsync } from '../useAsync';

const REFRESH_INTERVAL_MS = 30_000;
const WAITING_PREVIEW = 5;

/** Parada nula significa que a rota inteira está selecionada. */
interface Selection {
  planId: string;
  stopIndex: number | null;
}

export function DashboardPage() {
  const overview = useAsync(() => api.overview(), []);
  const waiting = useAsync(() => api.allWaitingDeliveries(), []);
  const [highlight, setHighlight] = useState<StopState | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const action = useAction();
  const reloadOverview = overview.reload;
  const reloadWaiting = waiting.reload;

  useEffect(() => {
    const timer = setInterval(() => { void reloadOverview(); void reloadWaiting(); }, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [reloadOverview, reloadWaiting]);

  async function reschedule(deliveryId: string) {
    await action.run(() => api.rescheduleDelivery(deliveryId));
    await Promise.all([reloadOverview(), reloadWaiting()]);
  }

  const day = overview.data;
  return (
    <>
      <PageHeader title={day ? formatLongDate(day.date) : 'Painel'}
                  note={day?.now ? `Atualizado às ${formatTime(day.now)}` : undefined}
                  action={<Link className="button primary" to="/planejar"><Icon name="add" size={18} />Planejar rota</Link>} />
      <ErrorMessage message={overview.error ?? waiting.error ?? action.error} />
      {!day && overview.loading && <div className="panel skeleton" aria-label="Carregando o painel" role="status" />}

      {day && day.routes.length === 0 && (
        <section className="panel empty-state">
          <h2>Nenhuma rota para hoje</h2>
          <p>Escolha as entregas, o motorista e o veículo para montar a primeira. O andamento aparece aqui.</p>
        </section>
      )}

      {day && day.routes.length > 0 && (
        <>
          <Progress day={day} highlight={highlight}
                    onHighlight={(state) => setHighlight(state === highlight ? null : state)} />
          <div className="dashboard-columns">
            <Timeline day={day} highlight={highlight} selection={selection} onSelect={setSelection} />
            <Alerts alerts={alertsOf(day)} busy={action.busy} onShow={setSelection}
                    onReschedule={(id) => void reschedule(id)} />
          </div>
        </>
      )}

      {day && day.routes.length === 0 && day.urgentWaitingDeliveries > 0 && (
        <Alerts alerts={alertsOf(day)} busy={action.busy} onShow={setSelection} onReschedule={() => {}} />
      )}

      {waiting.data && waiting.data.length > 0 && (
        <section className="panel">
          <div className="panel-title">
            <h2>Sem rota</h2>
            <Link to="/planejar">
              {waiting.data.length === 1 ? 'Ver a entrega' : `Ver as ${waiting.data.length} entregas`}
            </Link>
          </div>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Entrega</th><th>Destino</th><th>Janela</th><th className="number">Peso</th><th>Prioridade</th></tr></thead>
              <tbody>
                {[...waiting.data].sort(compareUrgency).slice(0, WAITING_PREVIEW).map((delivery) => (
                  <tr key={delivery.id}>
                    <th scope="row">{delivery.description}</th>
                    <td>{delivery.deliveryAddress}</td>
                    <td>{formatTime(delivery.windowStart)} às {formatTime(delivery.windowEnd)}</td>
                    <td className="number">{formatKg(delivery.weightKg)}</td>
                    <td>{delivery.priority === 'HIGH' ? <span className="tag-urgent">Urgente</span> : priorityLabels[delivery.priority]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

const PROGRESS_ORDER: StopState[] = ['done', 'transit', 'late', 'failed', 'planned'];

function Progress({ day, highlight, onHighlight }: {
  day: DailyOverview;
  highlight: StopState | null;
  onHighlight: (state: StopState) => void;
}) {
  const counts = countStops(day.routes);
  const total = PROGRESS_ORDER.reduce((sum, state) => sum + counts[state], 0);
  const present = PROGRESS_ORDER.filter((state) => counts[state] > 0);
  return (
    <section className="panel progress" aria-label="Situação das entregas de hoje">
      <div className="panel-title">
        <h2>{counts.done} de {total} {total === 1 ? 'entrega concluída' : 'entregas concluídas'}</h2>
        <span className="muted">Clique em uma situação para destacá-la nas rotas</span>
      </div>
      <div className="progress-bar" aria-hidden="true">
        {present.map((state) => <div key={state} className={`fill-${state}`} style={{ flexGrow: counts[state] }} />)}
      </div>
      <div className="actions">
        {present.map((state) => (
          <button key={state} type="button" className="filter" aria-pressed={highlight === state} onClick={() => onHighlight(state)}>
            <span className={`dot fill-${state}`} />{stopStateLabels[state]}<strong>{counts[state]}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

function describeRoutes(routes: RouteOverview[]): string {
  const count = (status: RouteOverview['status']) => routes.filter((route) => route.status === status).length;
  const parts: [number, string, string][] = [
    [count('IN_PROGRESS'), 'em andamento', 'em andamento'],
    [count('COMPLETED'), 'concluída', 'concluídas'],
    [count('PLANNED'), 'a iniciar', 'a iniciar'],
  ];
  return parts.filter(([total]) => total > 0).map(([total, one, many]) => `${total} ${total === 1 ? one : many}`).join(', ');
}

function Timeline({ day, highlight, selection, onSelect }: {
  day: DailyOverview;
  highlight: StopState | null;
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
}) {
  const scale = timeScale(day);
  const hours: number[] = [];
  for (let hour = scale.start + 60; hour < scale.end; hour += 120) hours.push(hour);
  const now = day.now ? positionOf(minutesOf(day.now), scale) : null;
  const selected = day.routes.find((route) => route.planId === selection?.planId);

  return (
    <section className="panel timeline" aria-label="Rotas de hoje">
      <div className="panel-title">
        <h2>Rotas de hoje</h2>
        <span className="muted">{describeRoutes(day.routes)}</span>
      </div>
      <div className="table-scroll">
        <div className="timeline-grid">
          <div className="timeline-hours" aria-hidden="true">
            {hours.map((hour) => <span key={hour} style={{ left: `${positionOf(hour, scale)}%` }}>{hour / 60}h</span>)}
          </div>
          <div className="timeline-lines" aria-hidden="true">
            {hours.map((hour) => <div key={hour} style={{ left: `${positionOf(hour, scale)}%` }} />)}
            {now !== null && now >= 0 && now <= 100 && <div className="timeline-now" style={{ left: `${now}%` }} />}
          </div>
          {day.routes.map((route) => {
            const positions = stopPositions(route.stops, scale);
            const reached = route.stops.reduce((last, stop, index) => (['done', 'failed'].includes(stopState(stop)) ? index : last), 0);
            const isSelected = route.planId === selection?.planId;
            return (
              <div key={route.planId} className={`timeline-route${isSelected ? ' selected' : ''}`}>
                <button type="button" className="timeline-driver" aria-pressed={isSelected && selection?.stopIndex === null}
                        onClick={() => onSelect({ planId: route.planId, stopIndex: null })}>
                  <strong>{route.driverName}</strong>
                  <span className="muted">{route.vehicleModel} {route.plate}</span>
                </button>
                <div className="timeline-track">
                  <div className="track" style={{ left: `${positions[0]}%`, width: `${positions[positions.length - 1] - positions[0]}%` }} />
                  <div className="track track-done" style={{ left: `${positions[0]}%`, width: `${positions[reached] - positions[0]}%` }} />
                  {route.stops.map((stop, index) => {
                    const state = stopState(stop);
                    const label = `Parada ${index + 1}, ${stop.description}, ${stopStateLabels[state]}`;
                    return (
                      <button key={stop.deliveryId} type="button" title={label} aria-label={label}
                              className={`stop stop-${state}${highlight && highlight !== state ? ' dimmed' : ''}`}
                              aria-pressed={isSelected && selection?.stopIndex === index}
                              style={{ left: `${positions[index]}%` }}
                              onClick={() => onSelect({ planId: route.planId, stopIndex: index })}>
                        {index + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="timeline-detail" aria-live="polite">
        {selected ? <Detail route={selected} stopIndex={selection?.stopIndex ?? null} />
          : <span className="muted">Clique em uma rota ou parada para ver os detalhes.</span>}
      </div>
    </section>
  );
}

function Detail({ route, stopIndex }: { route: RouteOverview; stopIndex: number | null }) {
  const nextIndex = route.stops.findIndex((stop) => ['transit', 'late', 'planned'].includes(stopState(stop)));
  const index = stopIndex ?? nextIndex;
  const stop = route.stops[index];
  const done = route.stops.filter((candidate) => candidate.status === 'DELIVERED').length;
  return (
    <>
      <div>
        <strong>{route.driverName}, {route.vehicleModel} {route.plate}</strong>
        <div>
          {!stop && 'Todas as paradas foram encerradas.'}
          {stop && `${stopIndex === null ? 'Próxima parada' : `Parada ${index + 1}`}: ${stop.description}, ${stop.address}`}
          {stop?.plannedArrival && `, prevista para ${formatTime(stop.plannedArrival)}`}
          {stop && `. ${stopStateLabels[stopState(stop)]}${stop.failureReason ? `: ${failureReasonLabels[stop.failureReason].toLowerCase()}` : ''}.`}
        </div>
      </div>
      <div>{done} de {route.stops.length} entregues{route.distanceKm !== null && `, rota de ${formatKm(route.distanceKm)}`}</div>
    </>
  );
}

function Alerts({ alerts, busy, onShow, onReschedule }: {
  alerts: Alert[];
  busy: boolean;
  onShow: (selection: Selection) => void;
  onReschedule: (deliveryId: string) => void;
}) {
  return (
    <section className="panel alerts" aria-label="Precisa de atenção">
      <h2>Precisa de atenção</h2>
      {alerts.length === 0 && <p className="muted">Tudo em dia. Atrasos e insucessos aparecem aqui.</p>}
      {alerts.map((alert) => {
        if (alert.kind === 'urgent') {
          return (
            <article key="urgent" className="alert alert-urgent">
              <Icon name="urgent" size={24} />
              <div>
                <h3>{alert.count === 1 ? '1 entrega urgente sem rota' : `${alert.count} entregas urgentes sem rota`}</h3>
                <Link className="button" to="/planejar">Planejar agora</Link>
              </div>
            </article>
          );
        }
        const stop = alert.route.stops[alert.stopIndex];
        const show = () => onShow({ planId: alert.route.planId, stopIndex: alert.stopIndex });
        if (alert.kind === 'late') {
          return (
            <article key={`late-${alert.route.planId}`} className="alert alert-late">
              <Icon name="late" size={24} />
              <div>
                <h3>Rota de {alert.route.driverName} atrasada {formatDelay(alert.minutes)}</h3>
                <p>
                  Parada {alert.stopIndex + 1}, {stop.description}, prevista para {formatTime(stop.plannedArrival!)}
                  {alert.others === 1 && '. Outra parada também atrasou'}
                  {alert.others > 1 && `. Outras ${alert.others} também atrasaram`}.
                </p>
                <button type="button" onClick={show}>Ver na rota</button>
              </div>
            </article>
          );
        }
        return (
          <article key={stop.deliveryId} className="alert alert-failed">
            <Icon name="failed" size={24} />
            <div>
              <h3>{stop.failureReason ? failureReasonLabels[stop.failureReason] : 'Insucesso'}</h3>
              <p>Parada {alert.stopIndex + 1} de {alert.route.driverName}, {stop.description}, {stop.address}.</p>
              <div className="actions">
                <button type="button" disabled={busy} onClick={() => onReschedule(stop.deliveryId)}>Reagendar</button>
                <button type="button" onClick={show}>Ver na rota</button>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
