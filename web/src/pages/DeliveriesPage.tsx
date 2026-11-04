import { useState, type FormEvent } from 'react';
import { api } from '../api/resources';
import type { Delivery, DeliveryDetails, DeliveryPriority, DeliveryStatus } from '../api/types';
import { useSession } from '../auth/AuthContext';
import { ErrorMessage, Field, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { deliveryStatusLabels, priorityLabels } from '../labels';
import { canCancelDelivery, canEditDelivery, isBackOffice, nextDeliveryStatus } from '../rules';
import { useAsync } from '../useAsync';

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
              <tr><th>Descrição</th><th>Coleta</th><th>Destino</th><th>Prioridade</th><th>Status</th><th>Ações</th></tr>
            </thead>
            <tbody>
              {deliveries.data.content.map((delivery) => {
                const next = nextDeliveryStatus(delivery.status);
                return (
                  <tr key={delivery.id}>
                    <td>{delivery.description}</td>
                    <td>{delivery.pickupAddress}</td>
                    <td>{delivery.deliveryAddress}</td>
                    <td>{priorityLabels[delivery.priority]}</td>
                    <td><StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} /></td>
                    <td>
                      <div className="actions">
                        {next && (
                          <button type="button" disabled={action.busy}
                                  onClick={() => void act(() => api.changeDeliveryStatus(delivery.id, next))}>
                            Marcar como {deliveryStatusLabels[next].toLowerCase()}
                          </button>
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

function DeliveryForm({ delivery, onClose, onSaved }: {
  delivery: Delivery | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    description: delivery?.description ?? '',
    pickupAddress: delivery?.pickupAddress ?? '',
    pickupLatitude: delivery ? String(delivery.pickupLatitude) : '',
    pickupLongitude: delivery ? String(delivery.pickupLongitude) : '',
    deliveryAddress: delivery?.deliveryAddress ?? '',
    deliveryLatitude: delivery ? String(delivery.deliveryLatitude) : '',
    deliveryLongitude: delivery ? String(delivery.deliveryLongitude) : '',
    priority: delivery?.priority ?? ('NORMAL' as DeliveryPriority),
  });
  const { error, busy, run } = useAction();

  function text(name: keyof typeof form, label: string, type: 'text' | 'coordinate' = 'text') {
    return (
      <Field label={label}>
        <input required value={form[name]} inputMode={type === 'coordinate' ? 'decimal' : undefined}
               onChange={(event) => setForm({ ...form, [name]: event.target.value })} />
      </Field>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const details: DeliveryDetails = {
      ...form,
      pickupLatitude: Number(form.pickupLatitude),
      pickupLongitude: Number(form.pickupLongitude),
      deliveryLatitude: Number(form.deliveryLatitude),
      deliveryLongitude: Number(form.deliveryLongitude),
    };
    const saved = await run(() => delivery
      ? api.updateDelivery(delivery.id, details, delivery.version)
      : api.createDelivery(details));
    if (saved) onSaved();
  }

  return (
    <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
      <h2>{delivery ? 'Editar entrega' : 'Nova entrega'}</h2>
      {text('description', 'Descrição')}
      <Field label="Prioridade">
        <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as DeliveryPriority })}>
          {Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      {text('pickupAddress', 'Endereço de coleta')}
      {text('pickupLatitude', 'Latitude da coleta', 'coordinate')}
      {text('pickupLongitude', 'Longitude da coleta', 'coordinate')}
      {text('deliveryAddress', 'Endereço de destino')}
      {text('deliveryLatitude', 'Latitude do destino', 'coordinate')}
      {text('deliveryLongitude', 'Longitude do destino', 'coordinate')}
      <ErrorMessage message={error} />
      <div className="form-actions">
        <button className="primary" type="submit" disabled={busy}>Salvar</button>
        <button type="button" onClick={onClose}>Voltar</button>
      </div>
    </form>
  );
}
