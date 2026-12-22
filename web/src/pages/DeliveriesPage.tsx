import { lazy, Suspense, useState, type FormEvent } from 'react';
import { api } from '../api/resources';
import type { AddressMatch, Delivery, DeliveryDetails, DeliveryPriority, DeliveryStatus } from '../api/types';
import { useAuth, useSession } from '../auth/AuthContext';
import { ErrorMessage, Field, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { FailureForm } from '../components/FailureForm';
import { deliveryStatusLabels, failureReasonLabels, formatKg, formatTime, priorityLabels } from '../labels';
import { canCancelDelivery, canEditDelivery, canRescheduleDelivery, isBackOffice, nextDeliveryStatus } from '../rules';
import { useAsync } from '../useAsync';

const LocationPicker = lazy(() => import('../components/LocationPicker'));

const PAGE_SIZE = 20;

export function DeliveriesPage() {
  const { role } = useSession();
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<DeliveryStatus | ''>('');
  const [priority, setPriority] = useState<DeliveryPriority | ''>('');
  const [editing, setEditing] = useState<Delivery | 'new' | null>(null);
  const deliveries = useAsync(() => api.listDeliveries({ page, size: PAGE_SIZE, status, priority }), [page, status, priority]);
  const action = useAction();
  const backOffice = isBackOffice(role);

  async function act(operation: () => Promise<unknown>) {
    await action.run(operation);
    await deliveries.reload();
  }

  return (
    <>
      <PageHeader title="Entregas" action={backOffice && (
        <button className="primary" type="button" onClick={() => setEditing('new')}>Nova entrega</button>
      )} />

      {editing && (
        <DeliveryForm key={editing === 'new' ? 'new' : editing.id} delivery={editing === 'new' ? null : editing}
                      onClose={() => setEditing(null)}
                      onSaved={() => { setEditing(null); void deliveries.reload(); }} />
      )}

      <div className="filters">
        <Field label="Status">
          <select value={status} onChange={(event) => { setStatus(event.target.value as DeliveryStatus | ''); setPage(0); }}>
            <option value="">Todos</option>
            {Object.entries(deliveryStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Prioridade">
          <select value={priority} onChange={(event) => { setPriority(event.target.value as DeliveryPriority | ''); setPage(0); }}>
            <option value="">Todas</option>
            {Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </div>

      <ErrorMessage message={deliveries.error ?? action.error} />

      {deliveries.data && deliveries.data.content.length === 0 && !deliveries.loading && (
        <p className="empty">{backOffice ? 'Nenhuma entrega encontrada.' : 'Nenhuma entrega atribuída a você.'}</p>
      )}

      {deliveries.data && deliveries.data.content.length > 0 && (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr><th>Entrega</th><th>Destino</th><th>Janela</th><th className="number">Peso</th><th>Prioridade</th><th>Status</th><th>Ações</th></tr>
            </thead>
            <tbody>
              {deliveries.data.content.map((delivery) => {
                const next = nextDeliveryStatus(delivery.status);
                return (
                  <tr key={delivery.id}>
                    <th scope="row">{delivery.description}</th>
                    <td>{delivery.deliveryAddress}</td>
                    <td className="nowrap">{formatTime(delivery.windowStart)} às {formatTime(delivery.windowEnd)}</td>
                    <td className="number">{formatKg(delivery.weightKg)}</td>
                    <td>{delivery.priority === 'HIGH' ? <span className="tag-urgent">Alta</span> : priorityLabels[delivery.priority]}</td>
                    <td>
                      <StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} />
                      {delivery.failureReason && (
                        <div className="muted small">
                          {failureReasonLabels[delivery.failureReason]}{delivery.rescheduledAs && ', reagendada'}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="actions">
                        {next && (
                          <button type="button" disabled={action.busy}
                                  onClick={() => void act(() => api.changeDeliveryStatus(delivery.id, next))}>
                            Marcar como {deliveryStatusLabels[next].toLowerCase()}
                          </button>
                        )}
                        {delivery.status === 'IN_TRANSIT' && (
                          <FailureForm busy={action.busy}
                                       onConfirm={(reason) => void act(() => api.failDelivery(delivery.id, reason))} />
                        )}
                        {backOffice && canRescheduleDelivery(delivery) && (
                          <button type="button" disabled={action.busy}
                                  onClick={() => void act(() => api.rescheduleDelivery(delivery.id))}>Reagendar</button>
                        )}
                        {backOffice && canEditDelivery(delivery) && (
                          <button type="button" onClick={() => setEditing(delivery)}>Editar</button>
                        )}
                        {backOffice && canCancelDelivery(delivery) && (
                          <button className="danger" type="button" disabled={action.busy}
                                  onClick={() => {
                                    if (window.confirm(`Cancelar a entrega "${delivery.description}"?`)) {
                                      void act(() => api.cancelDelivery(delivery.id));
                                    }
                                  }}>
                            Cancelar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {deliveries.data && <Pagination page={deliveries.data} onChange={setPage} />}
    </>
  );
}

function parsePosition(latitude: string, longitude: string): [number, number] | null {
  if (latitude === '' || longitude === '') return null;
  const position: [number, number] = [Number(latitude), Number(longitude)];
  return Math.abs(position[0]) <= 90 && Math.abs(position[1]) <= 180 ? position : null;
}

function DeliveryForm({ delivery, onClose, onSaved }: {
  delivery: Delivery | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const depot = useAsync(() => api.depot(), []);
  const [form, setForm] = useState({
    description: delivery?.description ?? '',
    deliveryAddress: delivery?.deliveryAddress ?? '',
    deliveryLatitude: delivery ? String(delivery.deliveryLatitude) : '',
    deliveryLongitude: delivery ? String(delivery.deliveryLongitude) : '',
    priority: delivery?.priority ?? ('NORMAL' as DeliveryPriority),
    weightKg: delivery ? String(delivery.weightKg) : '',
    windowStart: formatTime(delivery?.windowStart ?? '08:00'),
    windowEnd: formatTime(delivery?.windowEnd ?? '18:00'),
  });
  const { error, busy, run } = useAction();
  const position = parsePosition(form.deliveryLatitude, form.deliveryLongitude);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const details: DeliveryDetails = {
      ...form,
      deliveryLatitude: Number(form.deliveryLatitude),
      deliveryLongitude: Number(form.deliveryLongitude),
      weightKg: Number(form.weightKg),
    };
    const saved = await run(() => delivery
      ? api.updateDelivery(delivery.id, details, delivery.version)
      : api.createDelivery(details));
    if (saved) onSaved();
  }

  return (
    <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
      <h2>{delivery ? 'Editar entrega' : 'Nova entrega'}</h2>
      <Field label="Descrição">
        <input required maxLength={255} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
      </Field>
      <Field label="Prioridade">
        <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as DeliveryPriority })}>
          {Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <Field label="Peso (kg)">
        <input type="number" required min={1} max={50000} step={1} value={form.weightKg}
               onChange={(event) => setForm({ ...form, weightKg: event.target.value })} />
      </Field>
      <Field label="Receber a partir de">
        <input type="time" required value={form.windowStart} onChange={(event) => setForm({ ...form, windowStart: event.target.value })} />
      </Field>
      <Field label="Receber até">
        <input type="time" required value={form.windowEnd} onChange={(event) => setForm({ ...form, windowEnd: event.target.value })} />
      </Field>
      <AddressField address={form.deliveryAddress} onChange={(deliveryAddress) => setForm({ ...form, deliveryAddress })}
                    onFound={(latitude, longitude) => setForm((current) =>
                      ({ ...current, deliveryLatitude: String(latitude), deliveryLongitude: String(longitude) }))} />
      <div className="wide location">
        <div>
          <p>Busque o endereço ou clique no mapa para marcar o destino.</p>
          <Field label="Latitude">
            <input type="number" required min={-90} max={90} step="any" value={form.deliveryLatitude}
                   onChange={(event) => setForm({ ...form, deliveryLatitude: event.target.value })} />
          </Field>
          <Field label="Longitude">
            <input type="number" required min={-180} max={180} step="any" value={form.deliveryLongitude}
                   onChange={(event) => setForm({ ...form, deliveryLongitude: event.target.value })} />
          </Field>
        </div>
        {depot.data && (
          <Suspense fallback={<div className="location-picker" />}>
            <LocationPicker depot={depot.data} position={position} onPick={(latitude, longitude) =>
              setForm((current) => ({ ...current, deliveryLatitude: String(latitude), deliveryLongitude: String(longitude) }))} />
          </Suspense>
        )}
      </div>
      <ErrorMessage message={error} />
      <div className="form-actions">
        <button className="primary" type="submit" disabled={busy}>Salvar</button>
        <button type="button" onClick={onClose}>Voltar</button>
      </div>
    </form>
  );
}

/** A busca só acontece no botão: o serviço público usado por ela não permite sugestões enquanto se digita. */
function AddressField({ address, onChange, onFound }: {
  address: string;
  onChange: (address: string) => void;
  onFound: (latitude: number, longitude: number) => void;
}) {
  const { demo } = useAuth();
  const [matches, setMatches] = useState<AddressMatch[] | null>(null);
  const { error, busy, run } = useAction();

  function choose(match: AddressMatch) {
    onFound(match.latitude, match.longitude);
    setMatches(null);
  }

  async function search() {
    setMatches(null);
    await run(async () => {
      const found = await api.searchAddress(address);
      if (found.length === 1) choose(found[0]);
      else setMatches(found);
    });
  }

  return (
    <div className="wide address">
      <Field label="Endereço de destino">
        <input required maxLength={500} placeholder="Rua, número, bairro e cidade" value={address}
               onChange={(event) => { onChange(event.target.value); setMatches(null); }} />
      </Field>
      <button type="button" className="outline" disabled={busy || address.trim().length < 3} onClick={() => void search()}>
        {busy ? 'Buscando…' : 'Buscar no mapa'}
      </button>
      {demo && (
        <p className="muted small address-notice">
          A busca envia o texto digitado ao OpenStreetMap, e os outros visitantes veem o que você salvar. Não use
          endereços de pessoas reais.
        </p>
      )}
      <ErrorMessage message={error} />
      {matches && (
        <div className="address-matches" role="status">
          {matches.length === 0
            ? <p>Endereço não encontrado. Tente sem o complemento ou marque o destino no mapa.</p>
            : <p>Qual destes é o destino?</p>}
          {matches.map((match) => (
            <button key={`${match.latitude},${match.longitude}`} type="button" onClick={() => choose(match)}>{match.label}</button>
          ))}
          {matches.length > 0 && <p className="muted small">Resultados © colaboradores do OpenStreetMap</p>}
        </div>
      )}
    </div>
  );
}
