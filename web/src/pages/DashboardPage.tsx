import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { DailyOverview, RouteOverview } from '../api/types';
import { ErrorMessage, useAction } from '../components/common';
import { Icon, type IconName } from '../components/Icon';
import { RouteDialog } from '../components/RouteDialog';
import { Scene, VehicleImage } from '../components/Scene';
import { failureReasonLabels, formatLongDate, formatTime } from '../labels';
import {
  alertsOf, deliveredCount, featuredRoute, formatDelay, nextStop, routePulse, routePulseLabels, type Alert,
} from '../overview';
import { useAsync } from '../useAsync';

const REFRESH_INTERVAL_MS = 30_000;

export function DashboardPage() {
  const overview = useAsync(() => api.overview(), []);
  const [openPlanId, setOpenPlanId] = useState<string | null>(null);
  const action = useAction();
  const reload = overview.reload;

  useEffect(() => {
    const timer = setInterval(() => void reload(), REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [reload]);

  async function reschedule(deliveryId: string) {
    await action.run(() => api.rescheduleDelivery(deliveryId));
    await reload();
  }

  const day = overview.data;
  const featured = day && featuredRoute(day);
  const open = day?.routes.find((route) => route.planId === openPlanId);
  return (
    <div className="dashboard">
      <h1 className="visually-hidden">Painel</h1>
      <Scene>{featured && <Featured route={featured} />}</Scene>
      {overview.error && <div className="glass dashboard-error"><ErrorMessage message={overview.error} /></div>}
      {!day && overview.loading && <div className="glass skeleton" aria-label="Carregando o painel" role="status" />}
      {day && (
        <>
          <Today day={day} />
          <Alerts alerts={alertsOf(day)} onOpen={setOpenPlanId} />
          <Routes routes={day.routes} onOpen={setOpenPlanId} />
        </>
      )}
      {open && (
        <RouteDialog key={open.planId} route={open} busy={action.busy} error={action.error}
                     onReschedule={(id) => void reschedule(id)} onClose={() => setOpenPlanId(null)} />
      )}
    </div>
  );
}

function Progress({ route }: { route: RouteOverview }) {
  const late = routePulse(route) === 'late';
  return (
    <div className="route-progress" aria-hidden="true">
      <div className={late ? 'fill-late' : 'fill-done'} style={{ width: `${(deliveredCount(route) / route.stops.length) * 100}%` }} />
    </div>
  );
}

/** Ligado ao veículo do cenário, conta qual é a próxima chegada do dia. */
function Featured({ route }: { route: RouteOverview }) {
  const stop = nextStop(route)!;
  return (
    <section className="glass featured" aria-label="Próxima chegada">
      <div className="row">
        <span className="tile"><Icon name="plan" size={22} /></span>
        <div>
          <h3>{route.driverName}</h3>
          <p className="muted small">{stop.description} às {formatTime(stop.plannedArrival!)}</p>
        </div>
        <strong>{deliveredCount(route)}/{route.stops.length}</strong>
      </div>
      <Progress route={route} />
    </section>
  );
}

function Today({ day }: { day: DailyOverview }) {
  const stops = day.routes.reduce((sum, route) => sum + route.stops.length, 0);
  const delivered = day.routes.reduce((sum, route) => sum + deliveredCount(route), 0);
  const running = day.routes.filter((route) => route.status === 'IN_PROGRESS').length;
  return (
    <section className="glass today" aria-label="Resumo de hoje">
      <header><h2>Hoje</h2><span className="muted small">{formatLongDate(day.date)}</span></header>
      <div className="row"><span className="tile"><Icon name="deliveries" size={22} /></span><h3>Entregues</h3>
        <strong>{delivered} <small>de {stops}</small></strong></div>
      <div className="row"><span className="tile"><Icon name="vehicles" size={22} /></span><h3>Rotas em andamento</h3>
        <strong>{running} <small>de {day.routes.length}</small></strong></div>
      <Link className="row" to="/planejar"><span className="tile"><Icon name="waiting" size={22} /></span><h3>Sem rota</h3>
        <strong>{day.waitingDeliveries}</strong></Link>
    </section>
  );
}

function Alerts({ alerts, onOpen }: { alerts: Alert[]; onOpen: (planId: string) => void }) {
  return (
    <section className="glass alerts" aria-label="Precisa de atenção">
      <header><h2>Precisa de atenção</h2>{alerts.length > 0 && <span className="pill pill-late">{alerts.length}</span>}</header>
      {alerts.length === 0 && <p className="row muted">Tudo em dia. Atrasos e insucessos aparecem aqui.</p>}
      {alerts.map((alert) => {
        if (alert.kind === 'urgent') {
          return (
            <Link key="urgent" className="row" to="/planejar">
              <AlertText icon="urgent" title={alert.count === 1 ? '1 urgente sem rota' : `${alert.count} urgentes sem rota`}>
                Planejar agora
              </AlertText>
            </Link>
          );
        }
        const { route, stopIndex } = alert;
        const stop = route.stops[stopIndex];
        return (
          <button key={`${alert.kind}-${stop.deliveryId}`} type="button" className="row" onClick={() => onOpen(route.planId)}>
            {alert.kind === 'late' ? (
              <AlertText icon="late" title={route.driverName}>
                {formatDelay(alert.minutes)} de atraso na parada {stopIndex + 1}
              </AlertText>
            ) : (
              <AlertText icon="failed" title={stop.failureReason ? failureReasonLabels[stop.failureReason] : 'Insucesso'}>
                {stop.description}, {stop.address}
              </AlertText>
            )}
          </button>
        );
      })}
    </section>
  );
}

function AlertText({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <>
      <span className={`tile tile-${icon}`}><Icon name={icon} size={22} /></span>
      <span className="row-text"><strong>{title}</strong><span className="muted small">{children}</span></span>
      <Icon name="next" />
    </>
  );
}

function Routes({ routes, onOpen }: { routes: RouteOverview[]; onOpen: (planId: string) => void }) {
  return (
    <section className="glass day-routes" aria-label="Rotas de hoje">
      <header><h2>Rotas de hoje</h2></header>
      {routes.length === 0 ? (
        <div className="row empty-routes">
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
                <Progress route={route} />
                <span className={`pill pill-${pulse}`}>{routePulseLabels[pulse]}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
