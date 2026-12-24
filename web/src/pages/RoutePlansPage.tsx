import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { Delivery, Depot, Driver, RoutePlan, Vehicle } from '../api/types';
import { Card, ProgressTrack } from '../components/Card';
import { ErrorMessage, LoadError, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { DeliveredForm } from '../components/DeliveredForm';
import { FailureForm } from '../components/FailureForm';
import { Icon } from '../components/Icon';
import { RouteSource } from '../components/RouteSource';
import { LatePill, StopNumber, StopPills } from '../components/StopNumber';
import { VehicleImage } from '../components/VehicleImage';
import { formatClock, deliveryStatusLabels, failureReasonLabels, formatDay, formatKm, formatTime, routePlanStatusLabels } from '../labels';
import { isUrgentStop, planMarks, type StopMark } from '../overview';
import { groupPlans, isFinished, routePlanActions, type RoutePlanAction } from '../rules';
import { useAsync, useInterval } from '../useAsync';

const RouteMap = lazy(() => import('../components/RouteMap'));

const REFRESH_INTERVAL_MS = 30_000;

const actionLabels: Record<RoutePlanAction, string> = {
  start: 'Iniciar rota',
  complete: 'Concluir rota',
  cancel: 'Cancelar rota',
};

interface Reference {
  depot: Depot;
  drivers: Driver[];
  vehicles: Vehicle[];
}

/** Lista de rotas de um lado e a rota escolhida do outro. No celular, uma de cada vez. */
export function RoutePlansPage() {
  const [page, setPage] = useState(0);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const plans = useAsync(() => api.listRoutePlans(page), [page]);
  const reference = useAsync<Reference>(async () => {
    const [depot, drivers, vehicles] = await Promise.all([
      api.depot(), api.listDrivers(), api.listVehicles(),
    ]);
    return { depot, drivers: drivers.content, vehicles: vehicles.content };
  }, []);

  // Uma parada fica atrasada só com o passar do tempo.
  useInterval(() => void plans.reload(), REFRESH_INTERVAL_MS);

  // Um envio lento pode terminar depois de a pessoa trocar de rota ou de página: relê a página de agora e não escolhe rota.
  const reloadPlans = useRef(plans.reload);
  reloadPlans.current = plans.reload;

  const groups = groupPlans(plans.data?.content ?? []);
  const chosen = plans.data?.content.find((plan) => plan.id === chosenId);
  // Uma atualização pode mudar a ordem da lista, e não pode trocar a rota que está aberta ao lado.
  const lastShownId = useRef<string | null>(null);
  const shown = chosen ?? plans.data?.content.find((plan) => plan.id === lastShownId.current) ?? groups[0]?.plans[0];
  lastShownId.current = shown?.id ?? null;
  const driverOf = (plan: RoutePlan) => reference.data?.drivers.find((driver) => driver.id === plan.driverId);
  const vehicleOf = (plan: RoutePlan) => reference.data?.vehicles.find((vehicle) => vehicle.id === plan.vehicleId);

  function choose(id: string | null) {
    setChosenId(id);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <PageHeader title="Rotas" />
      <LoadError loads={[plans, reference]} />
      {!plans.data && plans.loading && <div className="card skeleton" aria-label="Carregando as rotas" role="status" />}
      {plans.data && !shown && (
        <Card icon="routes" title="Nenhuma rota ainda">
          <div className="block empty-routes">
            <p>Escolha as entregas, o motorista e o veículo para montar a primeira.</p>
            <Link className="button primary" to="/planejar">Planejar rota</Link>
          </div>
        </Card>
      )}
      {plans.data && shown && (
        <div className={`split${chosen ? ' split-open' : ''}`}>
          <div className="split-list">
            {groups.map((group) => (
              <Card key={group.title} icon={group.icon} title={group.title} aside={<span className="pill">{group.plans.length}</span>}>
                {group.plans.map((plan) => (
                  <button key={plan.id} type="button" className="row" aria-current={plan === shown || undefined} onClick={() => choose(plan.id)}>
                    <VehicleImage model={vehicleOf(plan)?.model ?? ''} />
                    <span className="row-text">
                      <strong>{driverOf(plan)?.name ?? 'Motorista'}</strong>
                      <span className="muted small">
                        {formatDay(plan.plannedDate)}, {plan.stops.length} {plan.stops.length === 1 ? 'parada' : 'paradas'}
                        {plan.status === 'CANCELLED' && ', cancelada'}
                      </span>
                      {plan.stops.some((stop) => stop.late) && <LatePill />}
                    </span>
                    <Icon name="next" />
                  </button>
                ))}
              </Card>
            ))}
            <Pagination page={plans.data} onChange={(next) => { choose(null); setPage(next); }} />
          </div>
          <PlanDetails key={shown.id} plan={shown} depot={reference.data?.depot ?? null} driver={driverOf(shown)} vehicle={vehicleOf(shown)}
                       onBack={() => choose(null)}
                       onChanged={() => reloadPlans.current()} />
        </div>
      )}
    </>
  );
}

function PlanDetails({ plan, depot, driver, vehicle, onBack, onChanged }: {
  plan: RoutePlan;
  depot: Depot | null;
  driver: Driver | undefined;
  vehicle: Vehicle | undefined;
  onBack: () => void;
  onChanged: () => Promise<unknown>;
}) {
  const [cancelling, setCancelling] = useState(false);
  const deliveries = useAsync(() => api.routePlanDeliveries(plan.id), [plan]);
  const path = useAsync(() => api.routePlanPath(plan.id), [plan.id]);
  const action = useAction();
  const stops = deliveries.data ?? [];
  const marks = useMemo(() => planMarks(plan, deliveries.data ?? []), [plan, deliveries.data]);
  const closed = stops.filter((delivery) => isFinished(delivery.status)).length;
  const allClosed = deliveries.data !== null && closed === stops.length;
  const cancelled = plan.status === 'CANCELLED';

  async function act(planAction: RoutePlanAction) {
    await action.run(() => api.runRoutePlanAction(plan.id, planAction));
    setCancelling(false);
    await onChanged();
  }

  async function update(operation: () => Promise<unknown>) {
    await action.run(operation);
    await deliveries.reload();
    // O selo de atraso da lista vem da rota, e pode ter saído com esta parada.
    await onChanged();
  }

  return (
    <section className="card split-detail route-details" aria-labelledby="route-details-title">
      <button type="button" className="split-back" onClick={onBack}><Icon name="previous" />Todas as rotas</button>
      <header>
        <VehicleImage model={vehicle?.model ?? ''} />
        <div>
          <h2 id="route-details-title">{driver?.name ?? 'Motorista'}</h2>
          <p className="muted small">
            {[formatDay(plan.plannedDate), vehicle && `${vehicle.model} ${vehicle.plate}`, plan.distanceKm !== null && formatKm(plan.distanceKm)]
              .filter(Boolean).join(', ')}
          </p>
        </div>
        <StatusBadge status={plan.status} label={routePlanStatusLabels[plan.status]} />
      </header>
      <ErrorMessage message={action.error} />
      <LoadError loads={[deliveries]} />
      {cancelled ? <p className="block">Rota cancelada. As entregas voltaram para a fila de planejamento.</p> : (
        <div className="block">
          <div className="line"><h3>Paradas encerradas</h3><span className="muted small">{closed} de {plan.stops.length}</span></div>
          <ProgressTrack done={closed} total={plan.stops.length} />
        </div>
      )}
      <div className="route-details-columns">
        <div className="map-section">
          {depot && deliveries.data ? (
            <Suspense fallback={<div className="route-map" />}>
              <RouteMap depot={depot} stops={deliveries.data} path={path.data} marks={marks} />
            </Suspense>
          ) : <div className="route-map" />}
          <p className="muted small"><RouteSource path={path.data} /></p>
        </div>
        <ol>
          {stops.map((delivery, index) => (
            <PlanStop key={delivery.id} delivery={delivery} position={index + 1} mark={marks[delivery.id]} busy={action.busy}
                      arrival={plan.stops.find((stop) => stop.deliveryId === delivery.id)?.plannedArrival ?? null}
                      showStatus={!cancelled} closable={plan.status === 'IN_PROGRESS' && delivery.status === 'IN_TRANSIT'} onUpdate={update} />
          ))}
        </ol>
      </div>
      {cancelling ? (
        <footer role="group" aria-label="Confirmar cancelamento">
          <p>Cancelar esta rota e devolver as entregas à fila?</p>
          <button type="button" className="danger" autoFocus disabled={action.busy} onClick={() => void act('cancel')}>Sim, cancelar</button>
          <button type="button" disabled={action.busy} onClick={() => setCancelling(false)}>Voltar</button>
        </footer>
      ) : routePlanActions(plan).length > 0 && (
        <footer>
          {plan.status === 'IN_PROGRESS' && !allClosed && <p className="muted">Encerre todas as paradas para concluir a rota.</p>}
          {routePlanActions(plan).map((planAction) => (
            <button key={planAction} type="button" className={planAction === 'cancel' ? '' : 'primary'}
                    disabled={action.busy || (planAction === 'complete' && !allClosed)}
                    onClick={() => (planAction === 'cancel' ? setCancelling(true) : void act(planAction))}>
              {actionLabels[planAction]}
            </button>
          ))}
        </footer>
      )}
    </section>
  );
}

function PlanStop({ delivery, arrival, position, mark, busy, showStatus, closable, onUpdate }: {
  delivery: Delivery;
  arrival: string | null;
  position: number;
  mark: StopMark | undefined;
  busy: boolean;
  showStatus: boolean;
  closable: boolean;
  onUpdate: (operation: () => Promise<unknown>) => Promise<void>;
}) {
  // Quem encerra a parada é o motorista. A operação só registra por ele quando precisa, por isso os botões ficam guardados.
  const [closing, setClosing] = useState(false);
  const note = delivery.failureReason ? failureReasonLabels[delivery.failureReason]
    : delivery.proof ? `${formatClock(delivery.proof.deliveredAt)}, recebida por ${delivery.proof.receivedBy}`
    : arrival && `Previsão ${formatTime(arrival)}`;
  return (
    <li className="block">
      <div className="route-stop">
        <StopNumber position={position} mark={mark} urgent={delivery.priority === 'HIGH'} />
        <span className="row-text">
          <strong>{delivery.description}</strong>
          <span className="muted small">{delivery.deliveryAddress}</span>
          {note && <span className="muted small">{note}</span>}
          <StopPills mark={mark} urgent={isUrgentStop(delivery.priority, mark)} />
        </span>
        {closable ? (
          <button type="button" aria-expanded={closing} aria-label={`Registrar o resultado de ${delivery.description}`}
                  onClick={() => setClosing(!closing)}>{closing ? 'Voltar' : 'Registrar'}</button>
        ) : showStatus && <StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} />}
      </div>
      {closable && closing && (
        <div className="actions">
          <DeliveredForm busy={busy} onConfirm={(receivedBy) => void onUpdate(() => api.deliverDelivery(delivery.id, receivedBy))} />
          <FailureForm busy={busy} onConfirm={(reason) => void onUpdate(() => api.failDelivery(delivery.id, reason))} />
        </div>
      )}
    </li>
  );
}
