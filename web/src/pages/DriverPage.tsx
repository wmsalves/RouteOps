import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { api } from '../api/resources';
import type { Delivery, FailureReason, RoutePlan } from '../api/types';
import { Card, RowText } from '../components/Card';
import { ErrorMessage, Field, LoadError, StatusBadge, useAction } from '../components/common';
import { Icon } from '../components/Icon';
import { RouteSource } from '../components/RouteSource';
import { SignaturePad } from '../components/Signature';
import { LatePill, StopNumber, StopPills } from '../components/StopNumber';
import { closedStopNotice, describeDriverError, DRIVER_TIMEOUT_MS, type StopAttempt } from '../driver';
import { deliveryStatusLabels, failureReasonLabels, formatDate, formatKg, formatKm, formatLongDate, formatTime, routePlanStatusLabels } from '../labels';
import { isUrgentStop, planMarks, type StopMark, type StopMarks } from '../overview';
import { currentPlan, isFinished } from '../rules';
import { useAsync, useInterval } from '../useAsync';

const RouteMap = lazy(() => import('../components/RouteMap'));
const PLANS_SHOWN = 20;
/** Mais espaçado que no painel, para poupar a bateria e os dados do celular. */
const REFRESH_INTERVAL_MS = 60_000;

/** Tela do motorista: uma parada por vez, com botões que dão para tocar com o polegar. */
export function DriverPage() {
  const plans = useAsync((updating) => api.listRoutePlans(0, PLANS_SHOWN, updating ? DRIVER_TIMEOUT_MS : undefined), []);
  /** A rota mudou, mas a lista não pôde ser lida de novo: pode haver outra rota que a tela não conhece. */
  const [outdated, setOutdated] = useState(false);
  const all = plans.data?.content ?? [];
  const current = currentPlan(all);
  const others = all.filter((plan) => plan !== current && plan.status !== 'CANCELLED');

  // Uma parada fica atrasada só com o passar do tempo. Sem rota aberta, não há o que atualizar.
  useInterval(() => void (async () => {
    if (!current) return;
    const updated = await plans.reload();
    // O aviso só sai se já existia antes desta leitura: um novo pode ter surgido enquanto ela estava a caminho.
    if (outdated && updated) setOutdated(false);
  })(), REFRESH_INTERVAL_MS);

  async function changePlan(id: string, change: 'start' | 'complete') {
    setOutdated(false);
    let recorded = false;
    try {
      const changed = await api.runRoutePlanAction(id, change, DRIVER_TIMEOUT_MS);
      recorded = true;
      // Se a próxima leitura falhar, a tela segue com o que a API já gravou, e não com o botão antigo.
      plans.setData((page) => page && { ...page, content: page.content.map((plan) => (plan.id === id ? changed : plan)) });
    } finally {
      const updated = await plans.reload();
      // Quando o próprio envio falhou, o erro dele já aparece junto do botão.
      setOutdated(recorded && !updated);
    }
  }

  return (
    <div className="driver">
      <h1 className="visually-hidden">Minha rota</h1>
      {!plans.data && <LoadError loads={[plans]} />}
      {!current && plans.loading && <div className="card skeleton" aria-label="Carregando a rota" role="status" />}
      {/* `plans.error` é o da leitura mais recente: uma resposta atrasada não tira o aviso. */}
      {outdated && plans.error && <LoadError loads={[{ error: 'Não deu para atualizar a rota.', reload: plans.reload }]} />}
      {/* Concluída a rota, só a leitura seguinte diz se há outra. */}
      {plans.data && !current && !plans.loading && !plans.error && (
        <Card icon="routes" title="Minha rota">
          <p className="block">Nenhuma rota aberta. Quando a operação planejar a próxima, ela aparece aqui.</p>
        </Card>
      )}
      {current && <CurrentRoute key={current.id} plan={current} onChange={(change) => changePlan(current.id, change)} />}
      {others.length > 0 && (
        <Card icon="waiting" title="Outras rotas">
          {others.map((plan) => (
            <div key={plan.id} className="row">
              <RowText icon="routes" title={formatDate(plan.plannedDate)}>
                {plan.stops.length} paradas{plan.distanceKm !== null && `, ${formatKm(plan.distanceKm)}`}
              </RowText>
              <StatusBadge status={plan.status} label={routePlanStatusLabels[plan.status]} />
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function CurrentRoute({ plan, onChange }: { plan: RoutePlan; onChange: (change: 'start' | 'complete') => Promise<void> }) {
  const deliveries = useAsync((updating) => api.routePlanDeliveries(plan.id, updating ? DRIVER_TIMEOUT_MS : undefined), [plan.id, plan.version]);
  const stopAction = useAction(describeDriverError);
  const [attempt, setAttempt] = useState<StopAttempt | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);

  const stops = (deliveries.data ?? []).map((delivery, index) => ({
    delivery, position: index + 1, arrival: plan.stops.find((stop) => stop.deliveryId === delivery.id)?.plannedArrival ?? null,
  }));
  const open = stops.filter(({ delivery }) => !isFinished(delivery.status));
  const closed = stops.filter(({ delivery }) => isFinished(delivery.status));
  const started = plan.status === 'IN_PROGRESS';
  // A ordem é uma sugestão: na rua, o motorista pode precisar atender outra parada antes.
  const next = open.find(({ delivery }) => delivery.id === chosenId) ?? open[0];
  const later = started ? open.filter((stop) => stop !== next) : open;
  const nextId = next?.delivery.id;
  const marks = useMemo(() => planMarks(plan, deliveries.data ?? [], nextId), [plan, deliveries.data, nextId]);

  const notice = closedStopNotice(deliveries.data ?? [], attempt);

  // O formulário que estava aberto pode ter deixado a página rolada, com o aviso fora da tela.
  useEffect(() => {
    if (notice) window.scrollTo({ top: 0 });
  }, [notice]);

  async function closeStop(tried: StopAttempt, operation: () => Promise<Delivery>) {
    setAttempt(tried);
    await stopAction.run(async () => {
      try {
        const closed = await operation();
        // Se a conexão cair antes da próxima leitura, a parada já registrada não volta a aparecer como aberta.
        deliveries.setData((list) => list && list.map((delivery) => (delivery.id === closed.id ? closed : delivery)));
      } finally {
        // Mesmo com erro: a parada pode ter sido registrada sem a resposta chegar, ou a operação pode tê-la mudado.
        await deliveries.reload();
      }
    });
  }

  function choose(id: string) {
    setAttempt(null);
    setChosenId(id);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <div className="driver-main">
        {notice && <p className="notice" role="status">{notice}</p>}
        <Card icon="routes" title="Minha rota" className="driver-route" aside={<span className="pill">{formatLongDate(plan.plannedDate)}</span>}>
          <div className="block">
            <div className="line">
              <h3>{closed.length} de {plan.stops.length} paradas encerradas</h3>
              {plan.distanceKm !== null && <span className="muted small">{formatKm(plan.distanceKm)}</span>}
            </div>
            {/* Um trecho por parada, na ordem da rota. A lista abaixo diz o mesmo em texto. */}
            <div className="stop-segments" aria-hidden="true">
              {plan.stops.map(({ deliveryId }) => {
                const mark = marks[deliveryId];
                return <span key={deliveryId} className={mark && `segment-${mark.state}${mark.next ? ' segment-next' : ''}`} />;
              })}
            </div>
          </div>
          <button type="button" className="driver-map-toggle" aria-expanded={showMap} disabled={!deliveries.data}
                  onClick={() => setShowMap(!showMap)}>
            <Icon name="routes" />{showMap ? 'Ocultar mapa' : 'Ver mapa da rota'}
          </button>
          {showMap && deliveries.data && <RouteOnMap planId={plan.id} stops={deliveries.data} marks={marks} />}
        </Card>

        {!deliveries.data && <LoadError loads={[deliveries]} />}

        {!started && (
          <PlanAction label="Iniciar rota" run={() => onChange('start')} />
        )}
        {started && next && (
          <NextStop key={next.delivery.id} {...next} mark={marks[next.delivery.id]} busy={stopAction.busy}
                    sending={stopAction.busy && attempt?.deliveryId === next.delivery.id}
                    error={attempt?.deliveryId === next.delivery.id ? stopAction.error : null} onBack={() => setAttempt(null)}
                    onDelivered={(receivedBy, signature) => void closeStop({ deliveryId: next.delivery.id, status: 'DELIVERED' },
                      () => api.deliverDelivery(next.delivery.id, receivedBy, signature, DRIVER_TIMEOUT_MS))}
                    onFailed={(reason) => void closeStop({ deliveryId: next.delivery.id, status: 'FAILED', reason },
                      () => api.failDelivery(next.delivery.id, reason, DRIVER_TIMEOUT_MS))} />
        )}
        {started && deliveries.data && !next && (
          <Card icon="done" title="Todas as paradas encerradas">
            <p className="block">Conclua a rota para avisar a operação e liberar o veículo.</p>
            <PlanAction label="Concluir rota" run={() => onChange('complete')} />
          </Card>
        )}
      </div>
      <div className="driver-side">
        {later.length > 0 && (
          <Card icon="plan" title={started ? 'Depois' : 'Paradas'} className="stop-timeline">
            {later.map(({ delivery, position, arrival }) => {
              const content = (
                <>
                  <StopNumber position={position} mark={marks[delivery.id]} urgent={delivery.priority === 'HIGH'} />
                  <span className="row-text">
                    <strong>{delivery.description}</strong><span className="muted small">{delivery.deliveryAddress}</span>
                    <StopPills mark={marks[delivery.id]} urgent={isUrgentStop(delivery.priority, marks[delivery.id])} />
                  </span>
                  {arrival && <strong>{formatTime(arrival)}</strong>}
                </>
              );
              return started ? (
                // Trocar de parada durante o envio esconderia o resultado dele.
                <button key={delivery.id} type="button" className="row" title="Atender esta parada agora" disabled={stopAction.busy}
                        onClick={() => choose(delivery.id)}>
                  {content}
                </button>
              ) : <div key={delivery.id} className="row">{content}</div>;
            })}
          </Card>
        )}
        {closed.length > 0 && (
          <Card icon="done" title="Encerradas">
            {closed.map(({ delivery }) => (
              <div key={delivery.id} className="row">
                <RowText icon={delivery.status === 'DELIVERED' ? 'done' : 'failed'} title={delivery.description}>
                  {delivery.failureReason ? failureReasonLabels[delivery.failureReason]
                    : delivery.proof ? `Recebida por ${delivery.proof.receivedBy}` : delivery.deliveryAddress}
                </RowText>
                <StatusBadge status={delivery.status} label={deliveryStatusLabels[delivery.status]} />
              </div>
            ))}
          </Card>
        )}
      </div>
    </>
  );
}

/** Cada botão guarda o próprio erro, para a falha de um não aparecer junto do outro. */
function PlanAction({ label, run }: { label: string; run: () => Promise<void> }) {
  const action = useAction(describeDriverError);
  return (
    <div className="driver-plan-action">
      <ErrorMessage message={action.error} />
      <button type="button" className="primary driver-action" disabled={action.busy} onClick={() => void action.run(run)}>
        {action.busy ? 'Enviando…' : label}
      </button>
    </div>
  );
}

/** Explica por que a parada ainda não pode ser confirmada. Só aparece se demorar, para não piscar a cada parada. */
function UpdatingHint() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 1000);
    return () => clearTimeout(timer);
  }, []);
  return visible ? <p className="wide" role="status">Atualizando as paradas. Aguarde para confirmar esta.</p> : null;
}

function RouteOnMap({ planId, stops, marks }: { planId: string; stops: Delivery[]; marks: StopMarks }) {
  const depot = useAsync(() => api.depot(), []);
  const path = useAsync(() => api.routePlanPath(planId), [planId]);
  return (
    <div className="map-section">
      <LoadError loads={[depot]} />
      {depot.data ? (
        <Suspense fallback={<div className="route-map" />}><RouteMap depot={depot.data} stops={stops} path={path.data} marks={marks} /></Suspense>
      ) : <div className="route-map" />}
      <p className="muted small"><RouteSource path={path.data} /></p>
    </div>
  );
}

interface NextStopProps {
  delivery: Delivery;
  position: number;
  arrival: string | null;
  mark: StopMark;
  busy: boolean;
  /** Falso quando o envio em andamento é o da parada anterior. */
  sending: boolean;
  error: string | null;
  onBack: () => void;
  onDelivered: (receivedBy: string, signature: string | null) => void;
  onFailed: (reason: FailureReason) => void;
}

function NextStop({ delivery, position, arrival, mark, busy, sending, error, onBack, onDelivered, onFailed }: NextStopProps) {
  // Encerrar uma parada não tem volta, por isso um toque só não basta.
  const [closing, setClosing] = useState<'delivered' | 'failed' | null>(null);
  const [receivedBy, setReceivedBy] = useState('');
  const [signature, setSignature] = useState('');
  const [reason, setReason] = useState<FailureReason | null>(null);
  const updating = busy && !sending;

  function back() {
    setClosing(null);
    setReason(null);
    onBack();
  }

  return (
    <Card icon="navigate" title="Próxima parada" className="next-stop" aside={delivery.priority === 'HIGH' && <span className="tag-urgent">Urgente</span>}>
      <div className="block">
        <div className="next-stop-title">
          <StopNumber position={position} mark={mark} urgent={delivery.priority === 'HIGH'} />
          <h3>{delivery.description}</h3>
          {arrival && <span className="next-stop-arrival"><span className="muted small">Previsão</span><strong>{formatTime(arrival)}</strong></span>}
        </div>
        {mark.state === 'late' && <LatePill />}
        <p className="next-stop-fact"><Icon name="place" />{delivery.deliveryAddress}</p>
        <p className="next-stop-fact">
          <Icon name="late" />Entregar das {formatTime(delivery.windowStart)} às {formatTime(delivery.windowEnd)}
        </p>
        <p className="next-stop-fact"><Icon name="deliveries" />{formatKg(delivery.weightKg)}</p>
      </div>
      {closing === null && (
        <div className="next-stop-actions">
          {updating && <UpdatingHint />}
          <a className="button wide navigate" target="_blank" rel="noreferrer"
             href={`https://www.google.com/maps/dir/?api=1&destination=${delivery.deliveryLatitude},${delivery.deliveryLongitude}`}>
            <Icon name="navigate" />Abrir no GPS
          </a>
          <button type="button" className="primary" onClick={() => setClosing('delivered')}><Icon name="done" />Entregue</button>
          <button type="button" onClick={() => setClosing('failed')}><Icon name="failed" />Não entregue</button>
        </div>
      )}
      {closing === 'delivered' && (
        <form className="next-stop-actions" aria-label="Comprovante de entrega"
              onSubmit={(event) => { event.preventDefault(); onDelivered(receivedBy, signature || null); }}>
          <div className="wide block proof-form">
            <Field label="Quem recebeu">
              <input required pattern=".*\S.*" title="Escreva o nome de quem recebeu" maxLength={120} autoFocus autoComplete="off"
                     autoCapitalize="words" value={receivedBy} onChange={(event) => setReceivedBy(event.target.value)} />
            </Field>
            <SignaturePad path={signature} onChange={setSignature} />
          </div>
          <ErrorMessage message={error} />
          {updating && <UpdatingHint />}
          <button type="submit" className="primary" disabled={busy}>{sending ? 'Enviando…' : 'Confirmar'}</button>
          <button type="button" disabled={busy} onClick={back}>Voltar</button>
        </form>
      )}
      {closing === 'failed' && (
        <form className="next-stop-actions" aria-label="Motivo do insucesso"
              onSubmit={(event) => { event.preventDefault(); if (reason) onFailed(reason); }}>
          <p className="wide">Por que não foi possível entregar?</p>
          {(Object.entries(failureReasonLabels) as [FailureReason, string][]).map(([value, label]) => (
            <label key={value} className="row choice">
              <input type="radio" name="failure-reason" disabled={busy} checked={reason === value} onChange={() => setReason(value)} />
              {label}
            </label>
          ))}
          <ErrorMessage message={error} />
          {updating && <UpdatingHint />}
          <button type="submit" className="primary" disabled={busy || !reason}>{sending ? 'Enviando…' : 'Confirmar'}</button>
          <button type="button" disabled={busy} onClick={back}>Voltar</button>
        </form>
      )}
    </Card>
  );
}
