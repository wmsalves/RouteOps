import { lazy, Suspense, useEffect, useMemo, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { Delivery, Driver, RouteEstimate, Vehicle } from '../api/types';
import { Card } from '../components/Card';
import { ErrorMessage, Field, LoadError, useAction } from '../components/common';
import { Icon } from '../components/Icon';
import { RouteSource } from '../components/RouteSource';
import { VehicleImage } from '../components/VehicleImage';
import { formatDate, formatKg, formatKm, formatTime, toIsoDate } from '../labels';
import { compareUrgency, moveItem } from '../rules';
import { useAsync } from '../useAsync';
import { useDebounced } from '../useDebounced';

// Carregado sob demanda para o Leaflet não pesar nas telas que não mostram mapa.
const RouteMap = lazy(() => import('../components/RouteMap'));

/** Mesmo limite da API. */
const MAX_STOPS = 50;
const ESTIMATE_DELAY_MS = 350;

type Step = 1 | 2 | 3;

const steps: { step: Step; label: string }[] = [
  { step: 1, label: 'Entregas' },
  { step: 2, label: 'Ordem' },
  { step: 3, label: 'Motorista e veículo' },
];

function tomorrow(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return toIsoDate(date);
}

interface Suggestion {
  previousOrder: string[];
  message: string;
  changed: boolean;
}

export function PlanningPage() {
  const reference = useAsync(async () => {
    const [waiting, drivers, vehicles, depot] = await Promise.all([
      api.allWaitingDeliveries(), api.listDrivers(), api.listVehicles(), api.depot(),
    ]);
    return { waiting, drivers: drivers.content, vehicles: vehicles.content, depot };
  }, []);
  const [chosenStep, setStep] = useState<Step>(1);
  const [date, setDate] = useState(tomorrow);
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [order, setOrderState] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  // Conjunto de entregas que já recebeu uma sugestão, para não desfazer o que o operador ordenou à mão.
  const [suggestedSet, setSuggestedSet] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const day = useAsync(async () => (date ? api.overview(date) : null), [date]);
  const orderKey = order.join();
  const settledKey = useDebounced(orderKey, ESTIMATE_DELAY_MS);
  const settledOrder = settledKey === '' ? [] : settledKey.split(',');
  const estimate = useAsync(async () => (settledOrder.length > 0 ? api.estimateRoute(settledOrder) : null), [settledKey]);
  // O traçado é um complemento do mapa: se falhar, as linhas retas continuam lá e o planejamento segue.
  const path = useAsync(async () => (settledOrder.length > 0
    ? { orderKey: settledKey, value: await api.routePath(settledOrder) } : null), [settledKey]);
  const currentPath = path.data?.orderKey === orderKey ? path.data.value : null;
  const action = useAction();

  const busyRoutes = (day.data?.routes ?? []).filter((route) => route.status !== 'COMPLETED');
  const busyDrivers = new Set(busyRoutes.map((route) => route.driverId));
  const busyVehicles = new Set(busyRoutes.map((route) => route.vehicleId));

  const queue = useMemo(() => [...(reference.data?.waiting ?? [])].sort(compareUrgency), [reference.data]);
  const stops = useMemo(() => order.flatMap((id) => queue.find((delivery) => delivery.id === id) ?? []), [order, queue]);
  const others = useMemo(() => queue.filter((delivery) => !order.includes(delivery.id)), [order, queue]);

  // Uma entrega escolhida pode entrar em outra rota enquanto esta é montada.
  useEffect(() => {
    if (!reference.data) return;
    const waiting = new Set(reference.data.waiting.map((delivery) => delivery.id));
    const kept = order.filter((id) => waiting.has(id));
    if (kept.length === order.length) return;
    setOrder(kept);
    setNotice('Uma entrega escolhida já entrou em outra rota e saiu da lista.');
  }, [reference.data, order]);

  // Qualquer mudança manual invalida o ganho mostrado, que vale só para a ordem sugerida.
  function setOrder(next: string[]) {
    setOrderState(next);
    setSuggestion(null);
    setNotice(null);
  }

  function toggle(id: string) {
    if (order.includes(id)) setOrder(order.filter((stop) => stop !== id));
    else if (order.length < MAX_STOPS) setOrder([...order, id]);
  }

  async function suggest() {
    await action.run(async () => {
      const result = await api.suggestRouteOrder(order);
      const changed = result.deliveryIds.join() !== order.join();
      const saved = result.originalDistanceKm - result.suggestedDistanceKm;
      setSuggestion({
        previousOrder: order,
        changed,
        message: !changed ? 'Esta já é a melhor ordem encontrada.'
          : saved > 0.05 ? `De ${formatKm(result.originalDistanceKm)} para ${formatKm(result.suggestedDistanceKm)}. Urgentes primeiro.`
            : 'Ordem ajustada para atender as urgentes primeiro e respeitar os limites.',
      });
      setOrderState(result.deliveryIds);
    });
  }

  function goTo(next: Step) {
    setStep(next);
    setNotice(null);
    const chosenSet = [...order].sort().join();
    // A ordem dos cliques não quer dizer nada: a rota já começa pela melhor encontrada.
    if (next === 2 && order.length > 1 && chosenSet !== suggestedSet) {
      setSuggestedSet(chosenSet);
      void suggest();
    }
  }

  async function create() {
    const driver = reference.data?.drivers.find((candidate) => candidate.id === driverId);
    const saved = await action.run(() => api.createRoutePlan({ driverId, vehicleId, plannedDate: date, deliveryIds: order }));
    if (saved) {
      setOrder([]);
      setStep(1);
      setSuggestedSet('');
      setDriverId('');
      setVehicleId('');
      setNotice(`Rota de ${driver?.name ?? 'motorista'} criada para ${formatDate(date)}.`);
    }
    // Recarrega também depois de uma recusa: outra pessoa pode ter usado a entrega, o motorista ou o veículo.
    await Promise.all([reference.reload(), day.reload()]);
  }

  const step: Step = stops.length === 0 ? 1 : chosenStep;
  const loadKg = stops.reduce((sum, delivery) => sum + delivery.weightKg, 0);
  const vehicle = reference.data?.vehicles.find((candidate) => candidate.id === vehicleId);
  const largestKg = Math.max(0, ...(reference.data?.vehicles ?? []).map((candidate) => candidate.capacityKg));
  const settled = settledKey === orderKey && !estimate.loading && estimate.error === null && !action.busy;
  const lateCount = stops.length === 0 ? 0 : estimate.data?.stops.filter((stop) => stop.late).length ?? 0;
  const tooHeavy = loadKg > largestKg;
  const canCreate = settled && stops.length > 0 && lateCount === 0 && date !== '' && driverId !== '' && !busyDrivers.has(driverId)
    && vehicle !== undefined && !busyVehicles.has(vehicleId) && vehicle.capacityKg >= loadKg;
  const reachable = (target: Step) => target === 1 || (stops.length > 0 && !tooHeavy && (target === 2 || (settled && lateCount === 0)));

  return (
    <>
      <header className="page-header">
        <h1>Planejar rota</h1>
        <ol className="steps">
          {steps.map(({ step: target, label }) => (
            <li key={target}>
              <button type="button" aria-current={target === step ? 'step' : undefined} disabled={!reachable(target)} onClick={() => goTo(target)}>
                <span className="step-number">{target}</span>{label}
              </button>
            </li>
          ))}
        </ol>
      </header>

      <ErrorMessage message={action.error} />
      <LoadError loads={[reference, day, estimate]} />
      {notice && <p className="notice" role="status">{notice} {stops.length === 0 && <Link to="/rotas">Ver rotas</Link>}</p>}
      {!reference.data && reference.loading && <div className="card skeleton" role="status" aria-label="Carregando as entregas" />}

      {reference.data && (
        <div className="planning">
          {step === 1 && (
            <Card icon="deliveries" title="Quais entregas?" className="planning-step"
                  aside={<span className="pill">{stops.length} de {queue.length}</span>}>
              {queue.length === 0 && (
                <p className="block">Todas as entregas já têm rota. <Link to="/entregas">Cadastrar entrega</Link></p>
              )}
              <div className="planning-list">
                {queue.map((delivery) => (
                  <label key={delivery.id} className="row choice">
                    <input type="checkbox" checked={order.includes(delivery.id)} onChange={() => toggle(delivery.id)} />
                    <span className="row-text">
                      <strong>{delivery.description}</strong>
                      <span className="muted small">{delivery.deliveryAddress}</span>
                      <span className="muted small">
                        {formatTime(delivery.windowStart)} às {formatTime(delivery.windowEnd)}, {formatKg(delivery.weightKg)}
                      </span>
                    </span>
                    {delivery.priority === 'HIGH' && <span className="tag-urgent">Urgente</span>}
                  </label>
                ))}
              </div>
              <footer>
                {order.length === MAX_STOPS && <p className="muted">Este é o máximo de paradas por rota.</p>}
                {tooHeavy && (
                  <p className="error" role="alert">São {formatKg(loadKg)}, e o maior veículo leva {formatKg(largestKg)}. Retire alguma entrega.</p>
                )}
                <button type="button" className="primary large" disabled={!reachable(2)} onClick={() => goTo(2)}>
                  {stops.length === 0 ? 'Escolha as entregas' : `Continuar com ${stops.length} ${stops.length === 1 ? 'entrega' : 'entregas'}`}
                </button>
              </footer>
            </Card>
          )}

          {step === 2 && (
            <Card icon="plan" title="Em que ordem?" className="planning-step"
                  aside={estimate.data && <span className="pill">{formatKm(estimate.data.distanceKm)}</span>}>
              {suggestion && (
                <div className="notice" role="status">
                  <span>{suggestion.message}</span>
                  {suggestion.changed && (
                    <button type="button" className="link" onClick={() => setOrder(suggestion.previousOrder)}>Desfazer</button>
                  )}
                </div>
              )}
              <div className="planning-list">
                <p className="departure muted">
                  <Icon name="depot" />Saída de {reference.data.depot.name}{estimate.data && ` às ${formatTime(estimate.data.departure)}`}
                </p>
                <ol>
                  {stops.map((delivery, index) => (
                    <StopRow key={delivery.id} delivery={delivery} index={index} last={index === stops.length - 1}
                             estimate={estimate.data} dragging={dragged === index}
                             onMove={(to) => setOrder(moveItem(order, index, to))}
                             onDragStart={() => setDragged(index)} onDragEnd={() => setDragged(null)}
                             onDrop={() => { if (dragged !== null) setOrder(moveItem(order, dragged, index)); setDragged(null); }} />
                  ))}
                </ol>
              </div>
              <footer>
                {lateCount > 0 && (
                  <p className="error" role="alert">
                    {lateCount === 1 ? '1 entrega chega' : `${lateCount} entregas chegam`} depois do limite. Mude a ordem ou retire uma entrega.
                  </p>
                )}
                {!suggestion && stops.length > 1 && (
                  <button type="button" disabled={action.busy} onClick={() => void suggest()}>Sugerir melhor ordem</button>
                )}
                <div className="step-buttons">
                  <button type="button" onClick={() => goTo(1)}>Voltar</button>
                  <button type="button" className="primary large" disabled={!reachable(3)} onClick={() => goTo(3)}>Continuar</button>
                </div>
              </footer>
            </Card>
          )}

          {step === 3 && (
            <Card icon="vehicles" title="Quem leva?" className="planning-step" aside={<span className="pill">{formatKg(loadKg)}</span>}>
              <div className="planning-list">
                <Field label="Data da rota">
                  <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                </Field>
                <DriverChoice drivers={reference.data.drivers} busy={busyDrivers} chosen={driverId} onChoose={setDriverId} />
                <VehicleChoice vehicles={reference.data.vehicles} busy={busyVehicles} loadKg={loadKg} chosen={vehicleId} onChoose={setVehicleId} />
              </div>
              <footer>
                {estimate.data && (
                  <p className="muted">
                    {stops.length} {stops.length === 1 ? 'parada' : 'paradas'}, {formatKm(estimate.data.distanceKm)}, última entrega às {formatTime(estimate.data.finish)}
                  </p>
                )}
                <div className="step-buttons">
                  <button type="button" onClick={() => goTo(2)}>Voltar</button>
                  <button type="button" className="primary large" disabled={!canCreate} onClick={() => void create()}>
                    {!date ? 'Escolha a data' : !driverId ? 'Escolha o motorista' : !vehicleId ? 'Escolha o veículo' : 'Criar rota'}
                  </button>
                </div>
              </footer>
            </Card>
          )}

          <section className="card planning-map" aria-label="Mapa">
            <Suspense fallback={<div className="route-map" />}>
              <RouteMap depot={reference.data.depot} stops={stops} others={step === 1 ? others : NONE} path={currentPath}
                        onToggle={step === 1 ? toggle : undefined} />
            </Suspense>
            <p className="muted small">
              {step === 1 && 'Clique em um ponto para incluir ou retirar a entrega. '}<RouteSource path={currentPath} />
            </p>
          </section>
        </div>
      )}
    </>
  );
}

const NONE: Delivery[] = [];

function DriverChoice({ drivers, busy, chosen, onChoose }: {
  drivers: Driver[]; busy: Set<string>; chosen: string; onChoose: (id: string) => void;
}) {
  return (
    <fieldset className="drivers">
      <legend>Motorista</legend>
      {drivers.length === 0 && <p className="block">Nenhum motorista cadastrado. <Link to="/motoristas">Cadastrar</Link></p>}
      {drivers.map((driver) => (
        <label key={driver.id} className="row choice">
          <input type="radio" name="driver" checked={chosen === driver.id} disabled={busy.has(driver.id)} onChange={() => onChoose(driver.id)} />
          <span className="row-text">
            <strong>{driver.name}</strong>
            {busy.has(driver.id) && <span className="muted small">Já tem rota</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Mostra quanto da capacidade a rota ocupa e bloqueia o veículo que não comporta a carga. */
function VehicleChoice({ vehicles, busy, loadKg, chosen, onChoose }: {
  vehicles: Vehicle[]; busy: Set<string>; loadKg: number; chosen: string; onChoose: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend>Veículo</legend>
      {vehicles.length === 0 && <p className="block">Nenhum veículo cadastrado. <Link to="/veiculos">Cadastrar</Link></p>}
      {vehicles.map((vehicle) => {
        const small = vehicle.capacityKg < loadKg;
        return (
          <label key={vehicle.id} className="row choice">
            <input type="radio" name="vehicle" checked={chosen === vehicle.id} disabled={small || busy.has(vehicle.id)}
                   onChange={() => onChoose(vehicle.id)} />
            <VehicleImage model={vehicle.model} />
            <span className="row-text">
              <strong>{vehicle.model}</strong>
              <span className="muted small">{vehicle.plate}, leva {formatKg(vehicle.capacityKg)}</span>
              {busy.has(vehicle.id) ? <span className="muted small">Já tem rota</span>
                : small && <span className="late-text small">Não comporta a carga</span>}
              <span className="track" aria-hidden="true">
                <span className="track-fill" style={{ width: `${Math.min(100, (loadKg / vehicle.capacityKg) * 100)}%` }} />
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

function StopRow({ delivery, index, last, estimate, dragging, onMove, onDragStart, onDragEnd, onDrop }: {
  delivery: Delivery;
  index: number;
  last: boolean;
  estimate: RouteEstimate | null;
  dragging: boolean;
  onMove: (to: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
}) {
  const prediction = estimate?.stops.find((stop) => stop.deliveryId === delivery.id);

  function start(event: DragEvent) {
    event.dataTransfer.effectAllowed = 'move';
    // O Firefox só inicia o arraste quando há algum dado.
    event.dataTransfer.setData('text/plain', delivery.id);
    onDragStart();
  }

  return (
    <li draggable className={`row${prediction?.late ? ' late' : ''}${dragging ? ' dragging' : ''}`} onDragStart={start}
        onDragEnd={onDragEnd} onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); onDrop(); }}>
      <span className={`stop-number${delivery.priority === 'HIGH' ? ' urgent' : ''}`}>{index + 1}</span>
      <span className="row-text">
        <strong>{delivery.description}</strong>
        <span className="muted small">{delivery.deliveryAddress}</span>
        {prediction && (
          <span className={`small ${prediction.late ? 'late-text' : 'muted'}`}>
            Chega {formatTime(prediction.arrival)}{prediction.late && `, limite ${formatTime(delivery.windowEnd)}`}
          </span>
        )}
      </span>
      <button type="button" className="icon-button" aria-label={`Subir ${delivery.description}`} disabled={index === 0}
              onClick={() => onMove(index - 1)}><Icon name="up" size={18} /></button>
      <button type="button" className="icon-button" aria-label={`Descer ${delivery.description}`} disabled={last}
              onClick={() => onMove(index + 1)}><Icon name="down" size={18} /></button>
    </li>
  );
}
