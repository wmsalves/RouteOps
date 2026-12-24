import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { DailyOverview, RouteOverview } from '../api/types';
import { Card, RowText } from '../components/Card';
import { LoadError, PageHeader, useAction } from '../components/common';
import { Icon } from '../components/Icon';
import { RouteDialog } from '../components/RouteDialog';
import { LatePill } from '../components/StopNumber';
import { VehicleImage } from '../components/VehicleImage';
import { failureReasonLabels, formatLongDate, formatTime } from '../labels';
import {
  alertsOf, deliveredCount, formatDelay, nextStopIndex, noArrivalsMessage, pendingCount, routePulse, routePulseLabels, upcomingArrivals, type Alert, type Arrival,
} from '../overview';
import { useAsync, useInterval } from '../useAsync';

const DayMap = lazy(() => import('../components/DayMap'));

const REFRESH_INTERVAL_MS = 30_000;
const ARRIVALS_SHOWN = 7;

export function DashboardPage() {
  const overview = useAsync(() => api.overview(), []);
  const [openPlanId, setOpenPlanId] = useState<string | null>(null);
  const action = useAction();
  const reload = overview.reload;

  useInterval(() => void reload(), REFRESH_INTERVAL_MS);

  async function reschedule(deliveryId: string) {
    await action.run(() => api.rescheduleDelivery(deliveryId));
    await reload();
  }

  const day = overview.data;
  const open = day?.routes.find((route) => route.planId === openPlanId);
  return (
    <>
      <PageHeader title="Painel" note={day ? formatLongDate(day.date) : undefined} action={day && day.routes.length > 0 && (
        <Link className="button primary plan-link" to="/planejar"><Icon name="add" />Planejar rota</Link>
      )} />
      <LoadError loads={[overview]} />
      {!day && overview.loading && <div className="card skeleton" aria-label="Carregando o painel" role="status" />}
      {day && (
        <div className="dashboard">
          <Today day={day} />
          <Alerts alerts={alertsOf(day)} onOpen={setOpenPlanId} />
          <Operation day={day} onOpen={setOpenPlanId} />
          <Arrivals arrivals={upcomingArrivals(day, ARRIVALS_SHOWN)} emptyMessage={noArrivalsMessage(day)} onOpen={setOpenPlanId} />
          <Routes routes={day.routes} onOpen={setOpenPlanId} />
        </div>
      )}
      {open && (
        <RouteDialog key={open.planId} route={open} busy={action.busy} error={action.error}
                     onReschedule={(id) => void reschedule(id)} onClose={() => setOpenPlanId(null)} />
      )}
    </>
  );
}

function sumOf(day: DailyOverview, count: (route: RouteOverview) => number): number {
  return day.routes.reduce((sum, route) => sum + count(route), 0);
}

function Operation({ day, onOpen }: { day: DailyOverview; onOpen: (planId: string) => void }) {
  return (
    <Card icon="routes" title="Operação de hoje" className="operation">
      <Suspense fallback={<div className="route-map day-map" />}><DayMap routes={day.routes} onOpen={onOpen} /></Suspense>
    </Card>
  );
}

/** Os números do dia, antes de qualquer lista. */
function Today({ day }: { day: DailyOverview }) {
  const running = day.routes.filter((route) => route.status === 'IN_PROGRESS').length;
  const stops = sumOf(day, (route) => route.stops.length);
  const delivered = sumOf(day, deliveredCount);
  return (
    <section className="figures" aria-label="Resumo">
      <Figure title="Entregas concluídas" value={delivered} note={`de ${stops}`}>
        <Track done={delivered} total={stops} />
      </Figure>
      <Figure title="Rotas em andamento" value={running} note={`de ${day.routes.length} no dia`} />
      <Figure title="Paradas restantes" value={sumOf(day, pendingCount)} note="nas rotas de hoje" />
      <Link className="figure-card" to="/planejar">
        <span className="muted">Entregas sem rota</span>
        <span className="figure-line"><strong className="figure">{day.waitingDeliveries}</strong><span className="muted small">a planejar</span></span>
        <Icon name="next" />
      </Link>
    </section>
  );
}

function Figure({ title, value, note, children }: { title: string; value: number; note: string; children?: ReactNode }) {
  return (
    <div className="figure-card">
      <span className="muted">{title}</span>
      <span className="figure-line"><strong className="figure">{value}</strong><span className="muted small">{note}</span></span>
      {children}
    </div>
  );
}

function Track({ done, total }: { done: number; total: number }) {
  return (
    <span className="track" aria-hidden="true">
      <span className="track-fill" style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }} />
    </span>
  );
}

function Arrivals({ arrivals, emptyMessage, onOpen }: { arrivals: Arrival[]; emptyMessage: string; onOpen: (planId: string) => void }) {
  return (
    <Card icon="late" title="Próximas chegadas" className="arrivals">
      {arrivals.length === 0 && <p className="block muted">{emptyMessage}</p>}
      <ol>
        {arrivals.map(({ route, stop }) => (
          <li key={stop.deliveryId}>
            <button type="button" onClick={() => onOpen(route.planId)}>
              <span className="row-text"><strong>{stop.description}</strong>
                <span className="muted small">{route.driverName}, {stop.address}</span></span>
              <strong>{formatTime(stop.plannedArrival!)}</strong>
            </button>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Alerts({ alerts, onOpen }: { alerts: Alert[]; onOpen: (planId: string) => void }) {
  return (
    <Card icon="alert" title="Precisa de atenção" aside={alerts.length > 0 && <span className="pill pill-late">{alerts.length}</span>}>
      {alerts.length === 0 && <p className="block muted">Tudo em dia. Atrasos e insucessos aparecem aqui.</p>}
      {alerts.map((alert) => {
        if (alert.kind === 'urgent') {
          return (
            <Link key="urgent" className="row" to="/planejar">
              <RowText icon="urgent" title={alert.count === 1 ? '1 urgente sem rota' : `${alert.count} urgentes sem rota`}>
                Planejar agora
              </RowText>
              <Icon name="next" />
            </Link>
          );
        }
        const { route, stopIndex } = alert;
        const stop = route.stops[stopIndex];
        return (
          <button key={`${alert.kind}-${stop.deliveryId}`} type="button" className="row" onClick={() => onOpen(route.planId)}>
            {alert.kind === 'late' ? (
              <RowText icon="late" title={route.driverName}>
                {formatDelay(alert.minutes)} de atraso na parada {stopIndex + 1}
              </RowText>
            ) : (
              <RowText icon="failed" title={stop.failureReason ? failureReasonLabels[stop.failureReason] : 'Insucesso'}>
                {stop.description}, {stop.address}
              </RowText>
            )}
            <Icon name="next" />
          </button>
        );
      })}
    </Card>
  );
}

function Routes({ routes, onOpen }: { routes: RouteOverview[]; onOpen: (planId: string) => void }) {
  return (
    <Card icon="vehicles" title="Rotas de hoje">
      {routes.length === 0 ? (
        <div className="block empty-routes">
          <p>Nenhuma rota para hoje. Escolha as entregas, o motorista e o veículo para montar a primeira.</p>
          <Link className="button primary" to="/planejar">Planejar rota</Link>
        </div>
      ) : (
        routes.map((route) => {
          const pulse = routePulse(route);
          const next = route.stops[nextStopIndex(route)];
          return (
            <button key={route.planId} type="button" className="row route-row" onClick={() => onOpen(route.planId)}>
              <VehicleImage model={route.vehicleModel} />
              <span className="row-text">
                <strong>{route.driverName}</strong>
                <span className="muted small">
                  {next ? `Próxima${next.plannedArrival ? ` às ${formatTime(next.plannedArrival)}` : ''}: ${next.address}` : route.vehicleModel}
                </span>
              </span>
              <span className="route-progress">
                <span className="small">{deliveredCount(route)} de {route.stops.length}<span className="muted"> entregues</span></span>
                <Track done={deliveredCount(route)} total={route.stops.length} />
              </span>
              {pulse === 'late' ? <LatePill /> : <span className={`pill pill-${pulse}`}>{routePulseLabels[pulse]}</span>}
            </button>
          );
        })
      )}
    </Card>
  );
}
