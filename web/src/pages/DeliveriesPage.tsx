import { lazy, Suspense, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { AddressMatch, Delivery, DeliveryDetails, DeliveryPriority, DeliveryStatus, Depot } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Card } from '../components/Card';
import { EmptyList, ErrorMessage, Field, LoadError, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { Icon, type IconName } from '../components/Icon';
import { SignatureImage } from '../components/Signature';
import { TrackingLink } from '../components/TrackingLink';
import { deliveryStatusLabels, failureReasonLabels, formatKg, formatMoment, formatTime, priorityLabels } from '../labels';
import { canCancelDelivery, canEditDelivery, canRescheduleDelivery, isFinished } from '../rules';
import { useAsync } from '../useAsync';

const LocationPicker = lazy(() => import('../components/LocationPicker'));
const RouteMap = lazy(() => import('../components/RouteMap'));

const PAGE_SIZE = 20;
const NONE: Delivery[] = [];

const statusIcons: Record<DeliveryStatus, IconName> = {
  CREATED: 'waiting',
  PLANNED: 'plan',
  IN_TRANSIT: 'vehicles',
  DELIVERED: 'done',
  FAILED: 'failed',
  CANCELLED: 'close',
};

/** Lista de entregas de um lado e a escolhida, ou o cadastro, do outro. */
export function DeliveriesPage() {
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<DeliveryStatus | ''>('');
  const [onlyUrgent, setOnlyUrgent] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Delivery | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const deliveries = useAsync(
    () => api.listDeliveries({ page, size: PAGE_SIZE, status, priority: onlyUrgent ? 'HIGH' : '' }), [page, status, onlyUrgent]);

  const list = deliveries.data?.content ?? NONE;
  const chosen = list.find((delivery) => delivery.id === chosenId);
  const shown = chosen ?? list[0];

  function open(id: string | null, form: Delivery | 'new' | null = null) {
    setChosenId(id);
    setEditing(form);
    setNotice(null);
    window.scrollTo({ top: 0 });
  }

  function filter(nextStatus: DeliveryStatus | '', urgent: boolean) {
    setStatus(nextStatus);
    setOnlyUrgent(urgent);
    setPage(0);
    open(null);
  }

  async function saved(delivery: Delivery) {
    // Uma entrega nova pode não caber no filtro atual, e quem cadastrou precisa vê-la na lista.
    if (editing === 'new') filter('', false);
    open(delivery.id);
    setNotice(`Entrega "${delivery.description}" salva.`);
    await deliveries.reload();
  }

  return (
    <>
      <PageHeader title="Entregas" action={(
        <button className="primary" type="button" onClick={() => open(null, 'new')}><Icon name="add" />Nova entrega</button>
      )} />

      <div className="chips" role="group" aria-label="Filtrar entregas">
        <button type="button" aria-pressed={status === ''} onClick={() => filter('', onlyUrgent)}>Todas</button>
        {(Object.entries(deliveryStatusLabels) as [DeliveryStatus, string][]).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={status === value} onClick={() => filter(value, onlyUrgent)}>{label}</button>
        ))}
        <button type="button" className="chip-urgent" aria-pressed={onlyUrgent} onClick={() => filter(status, !onlyUrgent)}>Só urgentes</button>
      </div>

      <LoadError loads={[deliveries]} />
      {notice && <p className="notice" role="status">{notice}</p>}
      {!deliveries.data && deliveries.loading && <div className="card skeleton" aria-label="Carregando as entregas" role="status" />}

      {deliveries.data && (
        <div className={`split split-wide${chosen || editing ? ' split-open' : ''}`}>
          <div className="split-list">
            <Card icon="deliveries" title={status === '' ? 'Todas as entregas' : deliveryStatusLabels[status]}
                  aside={<span className="pill">{deliveries.data.totalElements}</span>}>
              {/* Durante a troca de filtro, ou se ela falhar, a lista ainda é a anterior e não diz nada sobre o novo. */}
              {list.length === 0 && !deliveries.loading && !deliveries.error && (status !== '' || onlyUrgent
                ? <EmptyList message="Nenhuma entrega com este filtro." action="Limpar filtro" onAction={() => filter('', false)} />
                : <EmptyList message="Nenhuma entrega cadastrada." action={editing ? undefined : 'Cadastrar entrega'}
                             onAction={() => open(null, 'new')} />)}
              {list.length > 0 && (
                <div className="delivery-heading" aria-hidden="true"><span>Entrega</span><span>Situação</span><span>Receber</span></div>
              )}
              {list.map((delivery) => (
                <button key={delivery.id} type="button" className="row delivery-row" aria-current={(!editing && delivery === shown) || undefined}
                        onClick={() => open(delivery.id)}>
                  <span className="row-text">
                    <strong>{delivery.description}</strong><span className="muted small">{delivery.deliveryAddress}</span>
                  </span>
                  {delivery.priority === 'HIGH' && <span className="tag-urgent">Urgente</span>}
                  <StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} icon={statusIcons[delivery.status]} />
                  <span className={`delivery-limit${isFinished(delivery.status) ? ' muted' : ''}`}>Até {formatTime(delivery.windowEnd)}</span>
                  <Icon name="next" />
                </button>
              ))}
            </Card>
            <Pagination page={deliveries.data} onChange={(next) => { open(null); setPage(next); }} />
          </div>
          {editing ? (
            <DeliveryForm key={editing === 'new' ? 'new' : editing.id} delivery={editing === 'new' ? null : editing}
                          onClose={() => open(editing === 'new' ? null : editing.id)} onSaved={saved} />
          ) : shown && (
            <DeliveryDetailsCard key={shown.id} delivery={shown} onBack={() => open(null)} onEdit={() => open(shown.id, shown)}
                                 onChanged={async (message) => {
                                   open(shown.id);
                                   setNotice(message);
                                   await deliveries.reload();
                                 }} />
          )}
        </div>
      )}
    </>
  );
}

function DeliveryDetailsCard({ delivery, onBack, onEdit, onChanged }: {
  delivery: Delivery;
  onBack: () => void;
  onEdit: () => void;
  /** Recebe a mensagem de sucesso, ou nulo quando a API recusou e a lista precisa ser atualizada. */
  onChanged: (message: string | null) => Promise<void>;
}) {
  const [cancelling, setCancelling] = useState(false);
  const depot = useAsync(() => api.depot(), []);
  const action = useAction();
  const inRoute = delivery.status === 'PLANNED' || delivery.status === 'IN_TRANSIT';

  async function act(operation: () => Promise<unknown>, message: string) {
    const done = await action.run(operation);
    setCancelling(false);
    await onChanged(done ? message : null);
  }

  return (
    <section className="card split-detail delivery-details" aria-labelledby="delivery-details-title">
      <button type="button" className="split-back" onClick={onBack}><Icon name="previous" />Todas as entregas</button>
      <header>
        <h2 id="delivery-details-title">{delivery.description}</h2>
        {delivery.priority === 'HIGH' && <span className="tag-urgent">Urgente</span>}
        <StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} icon={statusIcons[delivery.status]} />
      </header>
      <ErrorMessage message={action.error} />
      <LoadError loads={[depot]} />
      {delivery.failureReason && (
        <p className="block failure-note">
          {failureReasonLabels[delivery.failureReason]}.
          {delivery.rescheduledAs ? ' Já foi reagendada como uma nova entrega.' : ' Reagende para ela voltar à fila de planejamento.'}
        </p>
      )}
      {delivery.proof && (
        <div className="block proof">
          <div>
            <h3>Recebida por {delivery.proof.receivedBy}</h3>
            <p className="muted">{formatMoment(delivery.proof.deliveredAt)}{!delivery.proof.signature && ', sem assinatura'}</p>
          </div>
          {delivery.proof.signature && <SignatureImage path={delivery.proof.signature} name={delivery.proof.receivedBy} />}
        </div>
      )}
      {delivery.status === 'DELIVERED' && !delivery.proof && <p className="block proof muted">Entregue sem comprovante.</p>}
      <dl className="block facts">
        <div className="wide"><dt>Destino</dt><dd>{delivery.deliveryAddress}</dd></div>
        <div><dt>Receber</dt><dd>{formatTime(delivery.windowStart)} às {formatTime(delivery.windowEnd)}</dd></div>
        <div><dt>Peso</dt><dd>{formatKg(delivery.weightKg)}</dd></div>
        <div><dt>Prioridade</dt><dd>{priorityLabels[delivery.priority]}</dd></div>
      </dl>
      {!isFinished(delivery.status) && <TrackingLink key={delivery.id} deliveryId={delivery.id} />}
      {depot.data ? (
        <Suspense fallback={<div className="route-map" />}><DestinationMap depot={depot.data} delivery={delivery} /></Suspense>
      ) : <div className="route-map" />}
      {cancelling ? (
        <footer role="group" aria-label="Confirmar cancelamento">
          <p>Cancelar esta entrega? Não dá para desfazer.</p>
          <button type="button" className="danger" autoFocus disabled={action.busy}
                  onClick={() => void act(() => api.cancelDelivery(delivery.id), `Entrega "${delivery.description}" cancelada.`)}>Sim, cancelar</button>
          <button type="button" disabled={action.busy} onClick={() => setCancelling(false)}>Voltar</button>
        </footer>
      ) : (canCancelDelivery(delivery) || canRescheduleDelivery(delivery)) && (
        <footer>
          {canCancelDelivery(delivery) && <button type="button" onClick={() => setCancelling(true)}>Cancelar entrega</button>}
          {canEditDelivery(delivery) && <button type="button" onClick={onEdit}>Editar</button>}
          {delivery.status === 'CREATED' && <Link className="button primary" to="/planejar">Planejar rota</Link>}
          {inRoute && <Link className="button primary" to="/rotas">Ver rotas</Link>}
          {canRescheduleDelivery(delivery) && (
            <button type="button" className="primary" disabled={action.busy}
                    onClick={() => void act(() => api.rescheduleDelivery(delivery.id), `"${delivery.description}" voltou para a fila de planejamento.`)}>
              Reagendar
            </button>
          )}
        </footer>
      )}
    </section>
  );
}

function DestinationMap({ depot, delivery }: { depot: Depot; delivery: Delivery }) {
  // A lista fica guardada para o mapa não se redesenhar a cada clique na tela.
  const [others] = useState(() => [delivery]);
  return <RouteMap depot={depot} stops={NONE} others={others} />;
}

function parsePosition(latitude: string, longitude: string): [number, number] | null {
  if (latitude === '' || longitude === '') return null;
  const position: [number, number] = [Number(latitude), Number(longitude)];
  return Math.abs(position[0]) <= 90 && Math.abs(position[1]) <= 180 ? position : null;
}

function DeliveryForm({ delivery, onClose, onSaved }: {
  delivery: Delivery | null;
  onClose: () => void;
  onSaved: (delivery: Delivery) => Promise<void>;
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
  const [unmarked, setUnmarked] = useState(false);
  const { error, busy, run } = useAction();
  const position = parsePosition(form.deliveryLatitude, form.deliveryLongitude);

  function mark(latitude: number, longitude: number) {
    setForm((current) => ({ ...current, deliveryLatitude: String(latitude), deliveryLongitude: String(longitude) }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setUnmarked(position === null);
    if (!position) return;
    const details: DeliveryDetails = {
      ...form,
      deliveryLatitude: position[0],
      deliveryLongitude: position[1],
      weightKg: Number(form.weightKg),
    };
    await run(async () => onSaved(await (delivery
      ? api.updateDelivery(delivery.id, details, delivery.version)
      : api.createDelivery(details))));
  }

  return (
    <form className="card split-detail delivery-form" aria-labelledby="delivery-form-title" onSubmit={(event) => void submit(event)}>
      <header>
        <span className="tile"><Icon name="deliveries" /></span>
        <h2 id="delivery-form-title">{delivery ? 'Editar entrega' : 'Nova entrega'}</h2>
      </header>
      <div className="block form-grid">
        <div className="wide">
          <Field label="O que vai ser entregue">
            <input required autoFocus maxLength={255} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
        </div>
        <Field label="Peso (kg)">
          <input type="number" required min={1} max={50000} step={1} value={form.weightKg}
                 onChange={(event) => setForm({ ...form, weightKg: event.target.value })} />
        </Field>
        <Field label="Prioridade">
          <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as DeliveryPriority })}>
            {Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Receber a partir de">
          <input type="time" required value={form.windowStart} onChange={(event) => setForm({ ...form, windowStart: event.target.value })} />
        </Field>
        <Field label="Receber até">
          <input type="time" required value={form.windowEnd} onChange={(event) => setForm({ ...form, windowEnd: event.target.value })} />
        </Field>
      </div>
      <div className="block form-destination">
        <AddressField address={form.deliveryAddress} onChange={(deliveryAddress) => setForm((current) => ({ ...current, deliveryAddress }))}
                      onFound={mark} />
        <p className="muted small">Busque o endereço ou clique no mapa para marcar o destino.</p>
        {depot.data ? (
          <Suspense fallback={<div className="location-picker" />}>
            <LocationPicker depot={depot.data} position={position} onPick={mark} />
          </Suspense>
        ) : <div className="location-picker" />}
        <details>
          <summary>Digitar as coordenadas</summary>
          <div className="form-grid">
            <Field label="Latitude">
              <input type="number" min={-90} max={90} step="any" value={form.deliveryLatitude}
                     onChange={(event) => setForm({ ...form, deliveryLatitude: event.target.value })} />
            </Field>
            <Field label="Longitude">
              <input type="number" min={-180} max={180} step="any" value={form.deliveryLongitude}
                     onChange={(event) => setForm({ ...form, deliveryLongitude: event.target.value })} />
            </Field>
          </div>
        </details>
      </div>
      <LoadError loads={[depot]} />
      <ErrorMessage message={error ?? (unmarked && !position ? 'Marque o destino no mapa antes de salvar.' : null)} />
      <footer>
        <button type="button" disabled={busy} onClick={onClose}>Voltar</button>
        <button className="primary" type="submit" disabled={busy}>{delivery ? 'Salvar' : 'Cadastrar entrega'}</button>
      </footer>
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
