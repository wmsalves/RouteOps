import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react';
import { api } from '../api/resources';
import type { Delivery, Driver, Page, RoutePlan, RouteSuggestion, Vehicle } from '../api/types';
import { useSession } from '../auth/AuthContext';
import { ErrorMessage, Field, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { deliveryStatusLabels, formatDate, formatKm, routePlanStatusLabels } from '../labels';
import { isBackOffice, moveItem, routePlanActions, type RoutePlanAction } from '../rules';
import { useAsync } from '../useAsync';

// Carregado sob demanda para o Leaflet não pesar nas telas que não mostram mapa.
const RouteMap = lazy(() => import('../components/RouteMap'));

function MapSection({ deliveries, total }: { deliveries: Delivery[]; total: number }) {
  return (
    <div className="map-section">
      <Suspense fallback={<p className="muted">Carregando mapa…</p>}>
        <RouteMap deliveries={deliveries} />
      </Suspense>
      <p className="muted">
        Linhas retas entre os pontos, não o trajeto pelas ruas.
        {deliveries.length < total && ` ${total - deliveries.length} parada(s) fora das 100 entregas mais recentes não aparecem.`}
      </p>
    </div>
  );
}

const actionLabels: Record<RoutePlanAction, string> = {
  start: 'Iniciar',
  complete: 'Concluir',
  cancel: 'Cancelar',
};

interface Reference {
  deliveries: Page<Delivery>;
  drivers: Driver[];
  vehicles: Vehicle[];
}

export function RoutePlansPage() {
  const { role } = useSession();
  const backOffice = isBackOffice(role);
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const plans = useAsync(() => api.listRoutePlans(page), [page]);
  // Motoristas não podem listar frota: para eles, a tela mostra só as entregas e a data de cada plano.
  const reference = useAsync<Reference>(async () => {
    const [deliveries, drivers, vehicles] = await Promise.all([
      api.allDeliveries(),
      backOffice ? api.listDrivers() : null,
      backOffice ? api.listVehicles() : null,
    ]);
    return { deliveries, drivers: drivers?.content ?? [], vehicles: vehicles?.content ?? [] };
  }, [backOffice]);
  const action = useAction();

  async function refresh() {
    await Promise.all([plans.reload(), reference.reload()]);
  }

  async function act(plan: RoutePlan, planAction: RoutePlanAction) {
    if (planAction === 'cancel' && !window.confirm('Cancelar este plano e devolver as entregas à fila?')) return;
    await action.run(() => api.runRoutePlanAction(plan.id, planAction));
    await refresh();
  }

  return (
    <>
      <PageHeader title="Planos de rota" action={backOffice && (
        <button className="primary" type="button" onClick={() => setCreating(true)}>Novo plano</button>
      )} />

      {creating && reference.data && (
        <RoutePlanForm reference={reference.data} onClose={() => setCreating(false)}
                       onSaved={() => { setCreating(false); void refresh(); }} />
      )}

      <ErrorMessage message={plans.error ?? reference.error ?? action.error} />

      {plans.data && plans.data.content.length === 0 && !plans.loading && (
        <p className="empty">{backOffice ? 'Nenhum plano criado.' : 'Nenhum plano atribuído a você.'}</p>
      )}

      <div className="cards">
        {plans.data?.content.map((plan) => (
          <PlanCard key={plan.id} plan={plan} reference={reference.data} busy={action.busy}
                    actions={routePlanActions(plan, role)} onAction={(planAction) => void act(plan, planAction)} />
        ))}
      </div>

      {plans.data && <Pagination page={plans.data} onChange={setPage} />}
    </>
  );
}

function PlanCard({ plan, reference, actions, busy, onAction }: {
  plan: RoutePlan;
  reference: Reference | null;
  actions: RoutePlanAction[];
  busy: boolean;
  onAction: (action: RoutePlanAction) => void;
}) {
  const driver = reference?.drivers.find((candidate) => candidate.id === plan.driverId);
  const vehicle = reference?.vehicles.find((candidate) => candidate.id === plan.vehicleId);
  const [showMap, setShowMap] = useState(false);
  const planDeliveries = useMemo(
    () => plan.deliveryIds.flatMap((id) => reference?.deliveries.content.find((delivery) => delivery.id === id) ?? []),
    [plan.deliveryIds, reference],
  );

  return (
    <article className="panel plan">
      <header>
        <h2>{formatDate(plan.plannedDate)}</h2>
        <StatusBadge status={plan.status} label={routePlanStatusLabels[plan.status]} />
      </header>
      {driver && <p className="muted">{driver.name}{vehicle && ` · ${vehicle.plate} (${vehicle.model})`}</p>}
      <ol className="stops">
        {plan.deliveryIds.map((deliveryId) => {
          const delivery = reference?.deliveries.content.find((candidate) => candidate.id === deliveryId);
          return (
            <li key={deliveryId}>
              {delivery
                ? <>{delivery.description} <span className="muted">→ {delivery.deliveryAddress}</span>{' '}
                    <StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} /></>
                : <span className="muted">Entrega {deliveryId.slice(0, 8)}</span>}
            </li>
          );
        })}
      </ol>
      {showMap && <MapSection deliveries={planDeliveries} total={plan.deliveryIds.length} />}
      <div className="actions">
        {actions.map((action) => (
          <button key={action} type="button" disabled={busy} className={action === 'cancel' ? 'danger' : 'primary'}
                  onClick={() => onAction(action)}>
            {actionLabels[action]}
          </button>
        ))}
        <button type="button" disabled={planDeliveries.length === 0} aria-expanded={showMap}
                onClick={() => setShowMap(!showMap)}>
          {showMap ? 'Ocultar mapa' : 'Ver mapa'}
        </button>
      </div>
    </article>
  );
}

function RoutePlanForm({ reference, onClose, onSaved }: { reference: Reference; onClose: () => void; onSaved: () => void }) {
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [plannedDate, setPlannedDate] = useState('');
  const [stops, setStopsState] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<RouteSuggestion | null>(null);
  const { error, busy, run } = useAction();
  const available = reference.deliveries.content.filter((delivery) => delivery.status === 'CREATED');

  // Qualquer mudança manual invalida as distâncias mostradas, que valem só para a ordem sugerida.
  function setStops(next: string[]) {
    setStopsState(next);
    setSuggestion(null);
  }

  function suggestOrder() {
    void run(async () => {
      const result = await api.suggestRouteOrder(stops);
      setStopsState(result.deliveryIds);
      setSuggestion(result);
    });
  }

  function toggle(id: string) {
    setStops(stops.includes(id) ? stops.filter((stop) => stop !== id) : [...stops, id]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const saved = await run(() => api.createRoutePlan({ driverId, vehicleId, plannedDate, deliveryIds: stops }));
    if (saved) onSaved();
  }

  const descriptionOf = (id: string) => available.find((delivery) => delivery.id === id)?.description ?? id;
  // Memorizado para o mapa só redesenhar e reenquadrar quando as paradas mudarem de verdade.
  const orderedStops = useMemo(
    () => stops.flatMap((id) => reference.deliveries.content.find((delivery) => delivery.id === id) ?? []),
    [stops, reference],
  );

  return (
    <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
      <h2>Novo plano</h2>
      <Field label="Motorista">
        <select required value={driverId} onChange={(event) => setDriverId(event.target.value)}>
          <option value="">Selecione</option>
          {reference.drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
        </select>
      </Field>
      <Field label="Veículo">
        <select required value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
          <option value="">Selecione</option>
          {reference.vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.plate} ({vehicle.model})</option>)}
        </select>
      </Field>
      <Field label="Data">
        <input type="date" required value={plannedDate} onChange={(event) => setPlannedDate(event.target.value)} />
      </Field>

      <fieldset className="wide">
        <legend>Entregas disponíveis</legend>
        {available.length === 0 && <p className="muted">Nenhuma entrega com status Criada.</p>}
        {available.map((delivery) => (
          <label key={delivery.id} className="check">
            <input type="checkbox" checked={stops.includes(delivery.id)} onChange={() => toggle(delivery.id)} />
            {delivery.description} <span className="muted">→ {delivery.deliveryAddress}</span>
          </label>
        ))}
      </fieldset>

      {stops.length > 0 && (
        <fieldset className="wide">
          <legend>Ordem das paradas</legend>
          <ol className="stops">
            {stops.map((stop, index) => (
              <li key={stop}>
                {descriptionOf(stop)}{' '}
                <button type="button" aria-label={`Subir ${descriptionOf(stop)}`} disabled={index === 0}
                        onClick={() => setStops(moveItem(stops, index, -1))}>↑</button>{' '}
                <button type="button" aria-label={`Descer ${descriptionOf(stop)}`} disabled={index === stops.length - 1}
                        onClick={() => setStops(moveItem(stops, index, 1))}>↓</button>
              </li>
            ))}
          </ol>
          <div className="suggestion">
            <button type="button" disabled={busy || stops.length < 2} onClick={suggestOrder}>Sugerir ordem</button>
            {suggestion && (
              <span className="muted" role="status">
                Em linha reta: {formatKm(suggestion.originalDistanceKm)} → {formatKm(suggestion.suggestedDistanceKm)}.
                Prioridades mais altas vêm primeiro, mesmo se o caminho ficar maior.
              </span>
            )}
          </div>
          <MapSection deliveries={orderedStops} total={stops.length} />
        </fieldset>
      )}

      <ErrorMessage message={error} />
      <div className="form-actions">
        <button className="primary" type="submit" disabled={busy || stops.length === 0}>Criar plano</button>
        <button type="button" onClick={onClose}>Voltar</button>
      </div>
    </form>
  );
}
