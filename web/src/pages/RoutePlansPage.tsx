import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { Delivery, Depot, Driver, RoutePlan, Vehicle } from '../api/types';
import { useSession } from '../auth/AuthContext';
import { ErrorMessage, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { FailureForm } from '../components/FailureForm';
import { Icon } from '../components/Icon';
import { RouteSource } from '../components/RouteSource';
import { deliveryStatusLabels, formatDate, formatKm, formatTime, routePlanStatusLabels } from '../labels';
import { isBackOffice, isFinished, routePlanActions, type RoutePlanAction } from '../rules';
import { useAsync } from '../useAsync';

const RouteMap = lazy(() => import('../components/RouteMap'));

const actionLabels: Record<RoutePlanAction, string> = {
  start: 'Iniciar rota',
  complete: 'Concluir rota',
  cancel: 'Cancelar',
};

interface Reference {
  depot: Depot;
  drivers: Driver[];
  vehicles: Vehicle[];
}

export function RoutePlansPage() {
  const { role } = useSession();
  const backOffice = isBackOffice(role);
  const [page, setPage] = useState(0);
  const plans = useAsync(() => api.listRoutePlans(page), [page]);
  // Motoristas não podem listar a frota: para eles, o cartão mostra só a rota.
  const reference = useAsync<Reference>(async () => {
    const [depot, drivers, vehicles] = await Promise.all([
      api.depot(), backOffice ? api.listDrivers() : null, backOffice ? api.listVehicles() : null,
    ]);
    return { depot, drivers: drivers?.content ?? [], vehicles: vehicles?.content ?? [] };
  }, [backOffice]);

  return (
    <>
      <PageHeader title={backOffice ? 'Rotas' : 'Minhas rotas'} action={backOffice && (
        <Link className="button primary" to="/planejar"><Icon name="add" size={18} />Planejar rota</Link>
      )} />
      <ErrorMessage message={plans.error ?? reference.error} />
      {plans.data && plans.data.content.length === 0 && !plans.loading && (
        <p className="empty">{backOffice ? 'Nenhuma rota criada ainda.' : 'Nenhuma rota atribuída a você.'}</p>
      )}
      <div className="cards">
        {plans.data?.content.map((plan) => (
          <PlanCard key={plan.id} plan={plan} reference={reference.data} onChanged={() => void plans.reload()} />
        ))}
      </div>
      {plans.data && <Pagination page={plans.data} onChange={setPage} />}
    </>
  );
}

function PlanCard({ plan, reference, onChanged }: { plan: RoutePlan; reference: Reference | null; onChanged: () => void }) {
  const { role } = useSession();
  const [showMap, setShowMap] = useState(false);
  const deliveries = useAsync(() => api.routePlanDeliveries(plan.id), [plan.id, plan.version]);
  const path = useAsync(async () => (showMap ? api.routePlanPath(plan.id) : null), [plan.id, showMap]);
  const action = useAction();
  const driver = reference?.drivers.find((candidate) => candidate.id === plan.driverId);
  const vehicle = reference?.vehicles.find((candidate) => candidate.id === plan.vehicleId);
  const allFinished = deliveries.data?.every((delivery) => isFinished(delivery.status)) ?? false;

  async function act(planAction: RoutePlanAction) {
    if (planAction === 'cancel' && !window.confirm('Cancelar esta rota e devolver as entregas à fila?')) return;
    await action.run(() => api.runRoutePlanAction(plan.id, planAction));
    onChanged();
    await deliveries.reload();
  }

  async function update(operation: () => Promise<unknown>) {
    await action.run(operation);
    await deliveries.reload();
  }

  return (
    <article className="panel plan">
      <header>
        <h2>{driver?.name ?? formatDate(plan.plannedDate)}</h2>
        <StatusBadge status={plan.status} label={routePlanStatusLabels[plan.status]} />
      </header>
      <p className="muted">
        {[
          driver && formatDate(plan.plannedDate),
          vehicle && `${vehicle.model} ${vehicle.plate}`,
          plan.distanceKm !== null && formatKm(plan.distanceKm),
        ].filter(Boolean).join(', ')}
      </p>
      <ErrorMessage message={deliveries.error ?? action.error} />
      <ol className="plan-stops">
        {deliveries.data?.map((delivery, index) => (
          <PlanStop key={delivery.id} delivery={delivery} arrival={plan.stops[index]?.plannedArrival ?? null}
                    position={index + 1} busy={action.busy} active={plan.status === 'IN_PROGRESS'} onUpdate={update} />
        ))}
      </ol>
      {showMap && reference && deliveries.data && (
        <div className="map-section">
          <Suspense fallback={<p className="muted">Carregando mapa…</p>}>
            <RouteMap depot={reference.depot} stops={deliveries.data} path={path.data} />
          </Suspense>
          <p className="muted"><RouteSource path={path.data} /></p>
        </div>
      )}
      <div className="actions">
        {routePlanActions(plan, role).map((planAction) => (
          <button key={planAction} type="button" className={planAction === 'cancel' ? 'danger' : 'primary'}
                  disabled={action.busy || (planAction === 'complete' && !allFinished)}
                  title={planAction === 'complete' && !allFinished ? 'Encerre todas as entregas primeiro' : undefined}
                  onClick={() => void act(planAction)}>
            {actionLabels[planAction]}
          </button>
        ))}
        <button type="button" disabled={!deliveries.data || !reference} aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>
          {showMap ? 'Ocultar mapa' : 'Ver mapa'}
        </button>
      </div>
    </article>
  );
}

function PlanStop({ delivery, arrival, position, busy, active, onUpdate }: {
  delivery: Delivery;
  arrival: string | null;
  position: number;
  busy: boolean;
  active: boolean;
  onUpdate: (operation: () => Promise<unknown>) => Promise<void>;
}) {
  return (
    <li>
      <span className={`stop-number${delivery.priority === 'HIGH' ? ' urgent' : ''}`}>{position}</span>
      <div className="stop-text">
        <span className="line">
          <strong>{delivery.description}</strong>
          <StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} />
        </span>
        <span className="muted">{delivery.deliveryAddress}{arrival && `, previsão ${formatTime(arrival)}`}</span>
        {active && delivery.status === 'IN_TRANSIT' && (
          <div className="actions">
            <button type="button" className="outline" disabled={busy}
                    onClick={() => void onUpdate(() => api.changeDeliveryStatus(delivery.id, 'DELIVERED'))}>Entregue</button>
            <FailureForm busy={busy} onConfirm={(reason) => void onUpdate(() => api.failDelivery(delivery.id, reason))} />
            <a className="button" target="_blank" rel="noreferrer"
               href={`https://www.google.com/maps/dir/?api=1&destination=${delivery.deliveryLatitude},${delivery.deliveryLongitude}`}>
              Abrir no GPS
            </a>
          </div>
        )}
      </div>
    </li>
  );
}
