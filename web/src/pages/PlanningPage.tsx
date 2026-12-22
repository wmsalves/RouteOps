import { lazy, Suspense, useMemo, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { Delivery, RouteEstimate } from '../api/types';
import { ErrorMessage, Field, useAction } from '../components/common';
import { Icon } from '../components/Icon';
import { RouteSource } from '../components/RouteSource';
import { formatDate, formatKg, formatKm, formatTime, toIsoDate } from '../labels';
import { compareUrgency, moveItem } from '../rules';
import { useAsync } from '../useAsync';
import { useDebounced } from '../useDebounced';

// Carregado sob demanda para o Leaflet não pesar nas telas que não mostram mapa.
const RouteMap = lazy(() => import('../components/RouteMap'));

/** Mesmo limite da API. */
const MAX_STOPS = 50;
const ESTIMATE_DELAY_MS = 350;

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
  const [date, setDate] = useState(tomorrow);
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [order, setOrderState] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [created, setCreated] = useState<string | null>(null);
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
  const vehicle = reference.data?.vehicles.find((candidate) => candidate.id === vehicleId);

  const queue = useMemo(() => [...(reference.data?.waiting ?? [])].sort(compareUrgency), [reference.data]);
  const stops = useMemo(() => order.flatMap((id) => queue.find((delivery) => delivery.id === id) ?? []), [order, queue]);
  const others = useMemo(() => queue.filter((delivery) => !order.includes(delivery.id)), [order, queue]);

  // Qualquer mudança manual invalida o ganho mostrado, que vale só para a ordem sugerida.
  function setOrder(next: string[]) {
    setOrderState(next);
    setSuggestion(null);
    setCreated(null);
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

  async function create() {
    const driver = reference.data?.drivers.find((candidate) => candidate.id === driverId);
    const saved = await action.run(() => api.createRoutePlan({ driverId, vehicleId, plannedDate: date, deliveryIds: order }));
    if (saved) {
      setOrder([]);
      setDriverId('');
      setVehicleId('');
      setCreated(`Rota de ${driver?.name ?? 'motorista'} criada para ${formatDate(date)}.`);
    }
    // Recarrega também depois de uma recusa: outra pessoa pode ter usado a entrega, o motorista ou o veículo.
    await Promise.all([reference.reload(), day.reload()]);
  }

  // Entregas que saíram da fila, por terem entrado em outra rota, deixam de contar como paradas.
  const missing = order.length - stops.length;
  const problem = missing > 0 && !reference.loading
    ? 'Alguma entrega escolhida entrou em outra rota.' : routeProblem(estimate.data, stops, vehicle?.capacityKg ?? null);
  const pendingChoice = !driverId ? 'Escolha o motorista.' : !vehicleId ? 'Escolha o veículo.' : !date ? 'Escolha a data.' : null;
  const cannotCreate = action.busy || estimate.loading || settledKey !== orderKey || estimate.error !== null || stops.length === 0 || problem !== null
    || pendingChoice !== null || busyDrivers.has(driverId) || busyVehicles.has(vehicleId);

  return (
    <>
      <header className="page-header planning-header">
        <h1>Planejar rota</h1>
        <Field label="Data">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Motorista">
          <select value={driverId} onChange={(event) => setDriverId(event.target.value)}>
            <option value="">Escolha</option>
            {reference.data?.drivers.map((driver) => (
              <option key={driver.id} value={driver.id} disabled={busyDrivers.has(driver.id)}>
                {driver.name}{busyDrivers.has(driver.id) && ' (já tem rota)'}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Veículo">
          <select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
            <option value="">Escolha</option>
            {reference.data?.vehicles.map((candidate) => (
              <option key={candidate.id} value={candidate.id} disabled={busyVehicles.has(candidate.id)}>
                {candidate.model} {candidate.plate}, {formatKg(candidate.capacityKg)}{busyVehicles.has(candidate.id) && ' (já tem rota)'}
              </option>
            ))}
          </select>
        </Field>
      </header>

      <ErrorMessage message={reference.error ?? day.error ?? estimate.error ?? action.error} />
      {created && <p className="notice" role="status">{created} <Link to="/rotas">Ver rotas</Link></p>}
      {!reference.data && reference.loading && <div className="panel skeleton" role="status" aria-label="Carregando as entregas" />}

      {reference.data && (
        <div className="planning-columns">
          <section className="panel flush" aria-label="Entregas sem rota">
            <div className="panel-title stacked">
              <h2>Entregas sem rota</h2>
              <span className="muted">
                {queue.length === 0 ? 'Fila vazia' : `${stops.length} de ${queue.length} escolhidas`}
                {order.length === MAX_STOPS && ', o máximo por rota'}
              </span>
            </div>
            {queue.length === 0 && (
              <p className="panel-note">Todas as entregas já têm rota. <Link to="/entregas">Cadastrar entrega</Link></p>
            )}
            <div className="queue">
              {queue.map((delivery) => (
                <label key={delivery.id} className={`queue-item${order.includes(delivery.id) ? ' chosen' : ''}`}>
                  <input type="checkbox" checked={order.includes(delivery.id)} onChange={() => toggle(delivery.id)} />
                  <span>
                    <span className="line"><strong>{delivery.description}</strong><span>{formatKg(delivery.weightKg)}</span></span>
                    <span className="muted">{delivery.deliveryAddress}</span>
                    <span className="line muted">
                      {formatTime(delivery.windowStart)} às {formatTime(delivery.windowEnd)}
                      {delivery.priority === 'HIGH' && <span className="tag-urgent">Urgente</span>}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="panel flush planning-map" aria-label="Mapa">
            <Suspense fallback={<div className="route-map" />}>
              <RouteMap depot={reference.data.depot} stops={stops} others={others} onToggle={toggle} path={currentPath} />
            </Suspense>
            <p className="panel-note muted">Clique em um ponto para incluir ou retirar a entrega. <RouteSource path={currentPath} /></p>
          </section>

          <section className="panel flush planning-stops" aria-label="Paradas da rota">
            <div className="panel-title stacked">
              <h2>
                {stops.length === 0 ? 'Nenhuma parada'
                  : `${stops.length} ${stops.length === 1 ? 'parada' : 'paradas'}${estimate.data ? `, ${formatKm(estimate.data.distanceKm)}` : ''}`}
              </h2>
              {stops.length > 0 && estimate.data && (
                <span className="muted">Última entrega concluída às {formatTime(estimate.data.finish)}</span>
              )}
              <button type="button" className="outline" disabled={action.busy || stops.length < 2} onClick={() => void suggest()}>
                Sugerir melhor ordem
              </button>
              {suggestion && (
                <div className="notice" role="status">
                  <span>{suggestion.message}</span>
                  {suggestion.changed && (
                    <button type="button" className="link" onClick={() => setOrder(suggestion.previousOrder)}>Desfazer</button>
                  )}
                </div>
              )}
            </div>
            {stops.length === 0 ? (
              <p className="panel-note">Escolha as entregas na lista ou no mapa. Elas aparecem aqui na ordem de atendimento.</p>
            ) : (
              <>
                <div className="departure">
                  <Icon name="depot" />Saída de {reference.data.depot.name}{estimate.data && ` às ${formatTime(estimate.data.departure)}`}
                </div>
                <ol className="route-stops">
                  {stops.map((delivery, index) => (
                    <StopRow key={delivery.id} delivery={delivery} index={index} last={index === stops.length - 1}
                             estimate={estimate.data} dragging={dragged === index}
                             onMove={(to) => setOrder(moveItem(order, index, to))}
                             onDragStart={() => setDragged(index)} onDragEnd={() => setDragged(null)}
                             onDrop={() => { if (dragged !== null) setOrder(moveItem(order, dragged, index)); setDragged(null); }} />
                  ))}
                </ol>
              </>
            )}
            <div className="planning-footer">
              <Load loadKg={stops.reduce((sum, delivery) => sum + delivery.weightKg, 0)} capacityKg={vehicle?.capacityKg ?? null} />
              {problem && <p className="error" role="alert">{problem}</p>}
              {!problem && stops.length > 0 && pendingChoice && <p className="muted">{pendingChoice}</p>}
              <button type="button" className="primary large" disabled={cannotCreate} onClick={() => void create()}>Criar rota</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

/** Os mesmos motivos de recusa da API, mostrados antes de tentar. */
function routeProblem(estimate: RouteEstimate | null, stops: Delivery[], capacityKg: number | null): string | null {
  const loadKg = stops.reduce((sum, delivery) => sum + delivery.weightKg, 0);
  if (capacityKg !== null && loadKg > capacityKg) {
    return `Passou ${formatKg(loadKg - capacityKg)} do limite. Retire uma entrega ou troque o veículo.`;
  }
  const late = stops.length === 0 ? 0 : estimate?.stops.filter((stop) => stop.late).length ?? 0;
  if (late === 0) return null;
  return `${late === 1 ? '1 entrega chega' : `${late} entregas chegam`} depois do limite. Mude a ordem ou peça uma sugestão.`;
}

function Load({ loadKg, capacityKg }: { loadKg: number; capacityKg: number | null }) {
  const over = capacityKg !== null && loadKg > capacityKg;
  return (
    <div className={over ? 'load over' : 'load'}>
      <div className="line">
        <span>Carga do veículo</span>
        <strong>{capacityKg === null ? formatKg(loadKg) : `${loadKg.toLocaleString('pt-BR')} de ${formatKg(capacityKg)}`}</strong>
      </div>
      <div className="load-bar" aria-hidden="true">
        <div style={{ width: `${capacityKg === null ? 0 : Math.min(100, (loadKg / capacityKg) * 100)}%` }} />
      </div>
    </div>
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
    <li draggable className={`${prediction?.late ? 'late' : ''}${dragging ? ' dragging' : ''}`} onDragStart={start}
        onDragEnd={onDragEnd} onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); onDrop(); }}>
      <span className={`stop-number${delivery.priority === 'HIGH' ? ' urgent' : ''}`}>{index + 1}</span>
      <span className="stop-text">
        <strong>{delivery.description}</strong>
        <span className="muted">{delivery.deliveryAddress}</span>
        {prediction && (
          <span className={prediction.late ? 'late-text' : 'muted'}>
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
