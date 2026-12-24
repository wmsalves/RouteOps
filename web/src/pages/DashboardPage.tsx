import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { DailyOverview, RouteOverview } from '../api/types';
import { Card, ProgressTrack, RowText } from '../components/Card';
import { ErrorMessage, useAction } from '../components/common';
import { Icon } from '../components/Icon';
import { RouteDialog } from '../components/RouteDialog';
import { LatePill } from '../components/StopNumber';
import { VehicleImage } from '../components/VehicleImage';
import { failureReasonLabels, formatLongDate, formatTime } from '../labels';
import {
  alertsOf, deliveredCount, formatDelay, noArrivalsMessage, pendingCount, routePulse, routePulseLabels, upcomingArrivals, type Alert, type Arrival,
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
      <h1 className="visually-hidden">Painel</h1>
      <ErrorMessage message={overview.error} />
      {!day && overview.loading && <div className="card skeleton" aria-label="Carregando o painel" role="status" />}
      {day && (
        <div className="dashboard">
          <Operation day={day} onOpen={setOpenPlanId} />
          <div className="dashboard-stack">
            <Today day={day} />
            <Alerts alerts={alertsOf(day)} onOpen={setOpenPlanId} />
          </div>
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
  const stops = sumOf(day, (route) => route.stops.length);
  const delivered = sumOf(day, deliveredCount);
  return (
    <Card icon="routes" title="Operação de hoje" className="operation" aside={<span className="pill">{formatLongDate(day.date)}</span>}>
      <Suspense fallback={<div className="route-map day-map" />}><DayMap routes={day.routes} onOpen={onOpen} /></Suspense>
      <div className="block">
        <div className="line"><h3>Entregas concluídas</h3><span className="muted small">{delivered} de {stops}</span></div>
        <ProgressTrack done={delivered} total={stops} />
      </div>
    </Card>
  );
}

function Today({ day }: { day: DailyOverview }) {
  const running = day.routes.filter((route) => route.status === 'IN_PROGRESS').length;
  return (
    <Card icon="dashboard" title="Resumo">
      <div className="row"><RowText icon="vehicles" title="Rotas em andamento">De {day.routes.length} no dia</RowText>
        <strong className="figure">{running}</strong></div>
      <div className="row"><RowText icon="deliveries" title="Paradas restantes">Nas rotas de hoje</RowText>
        <strong className="figure">{sumOf(day, pendingCount)}</strong></div>
      <Link className="row" to="/planejar"><RowText icon="waiting" title="Entregas sem rota">Aguardando planejamento</RowText>
        <strong className="figure">{day.waitingDeliveries}</strong></Link>
    </Card>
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
    <Card icon="vehicles" title="Rotas de hoje" className="day-routes">
      {routes.length === 0 ? (
        <div className="block empty-routes">
          <p>Nenhuma rota para hoje. Escolha as entregas, o motorista e o veículo para montar a primeira.</p>
          <Link className="button primary" to="/planejar">Planejar rota</Link>
        </div>
      ) : (
        <div className="route-cards">
          {routes.map((route) => {
            const pulse = routePulse(route);
            return (
              <button key={route.planId} type="button" className="route-card" onClick={() => onOpen(route.planId)}>
                <VehicleImage model={route.vehicleModel} />
                <span className="line"><strong>{route.driverName}</strong>
                  <span className="muted small">{deliveredCount(route)}/{route.stops.length}</span></span>
                <span className="track" aria-hidden="true">
                  <span className="track-fill" style={{ width: `${(deliveredCount(route) / route.stops.length) * 100}%` }} />
                </span>
                {pulse === 'late' ? <LatePill /> : <span className={`pill pill-${pulse}`}>{routePulseLabels[pulse]}</span>}
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}
