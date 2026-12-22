import { lazy, Suspense, useState } from 'react';
import { api } from '../api/resources';
import type { Delivery, FailureReason, RoutePlan } from '../api/types';
import { Card, ProgressTrack, RowText } from '../components/Card';
import { ErrorMessage, Field, StatusBadge, useAction } from '../components/common';
import { Icon } from '../components/Icon';
import { RouteSource } from '../components/RouteSource';
import { SignaturePad } from '../components/Signature';
import { deliveryStatusLabels, failureReasonLabels, formatDate, formatKg, formatKm, formatLongDate, formatTime, routePlanStatusLabels } from '../labels';
import { currentPlan, isFinished } from '../rules';
import { useAsync } from '../useAsync';

const RouteMap = lazy(() => import('../components/RouteMap'));
const PLANS_SHOWN = 20;

/** Tela do motorista: uma parada por vez, com botões que dão para tocar com o polegar. */
export function DriverPage() {
  const plans = useAsync(() => api.listRoutePlans(0, PLANS_SHOWN), []);
  const all = plans.data?.content ?? [];
  const current = currentPlan(all);
  const others = all.filter((plan) => plan !== current && plan.status !== 'CANCELLED');

  return (
    <div className="driver">
      <h1 className="visually-hidden">Minha rota</h1>
      <ErrorMessage message={plans.error} />
      {!plans.data && plans.loading && <div className="card skeleton" aria-label="Carregando a rota" role="status" />}
      {plans.data && !current && (
        <Card icon="routes" title="Minha rota">
          <p className="block">Nenhuma rota aberta. Quando a operação planejar a próxima, ela aparece aqui.</p>
        </Card>
      )}
      {current && <CurrentRoute key={current.id} plan={current} onChanged={plans.reload} />}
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

function CurrentRoute({ plan, onChanged }: { plan: RoutePlan; onChanged: () => Promise<void> }) {
  const deliveries = useAsync(() => api.routePlanDeliveries(plan.id), [plan.id, plan.version]);
  const action = useAction();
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

  async function closeStop(operation: () => Promise<unknown>) {
    if (await action.run(operation)) setChosenId(null);
    // Mesmo com erro: a operação pode ter mudado a parada enquanto a tela estava aberta.
    await deliveries.reload();
  }

  async function changePlan(planAction: 'start' | 'complete') {
    await action.run(() => api.runRoutePlanAction(plan.id, planAction));
    await onChanged();
  }

  function choose(id: string) {
    setChosenId(id);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <Card icon="vehicles" title="Minha rota" aside={<span className="pill">{formatLongDate(plan.plannedDate)}</span>}>
        <div className="block">
          <div className="line">
            <h3>{closed.length} de {plan.stops.length} paradas encerradas</h3>
            {plan.distanceKm !== null && <span className="muted small">{formatKm(plan.distanceKm)}</span>}
          </div>
          <ProgressTrack done={closed.length} total={plan.stops.length} />
        </div>
        <button type="button" className="driver-map-toggle" aria-expanded={showMap} disabled={!deliveries.data}
                onClick={() => setShowMap(!showMap)}>
          <Icon name="routes" />{showMap ? 'Ocultar mapa' : 'Ver mapa da rota'}
        </button>
        {showMap && deliveries.data && <RouteOnMap planId={plan.id} stops={deliveries.data} />}
      </Card>

      <ErrorMessage message={deliveries.error ?? action.error} />

      {!started && (
        <button type="button" className="primary driver-action" disabled={action.busy} onClick={() => void changePlan('start')}>
          Iniciar rota
        </button>
      )}
      {started && next && (
        <NextStop key={next.delivery.id} {...next} busy={action.busy}
                  onDelivered={(receivedBy, signature) => void closeStop(() => api.deliverDelivery(next.delivery.id, receivedBy, signature))}
                  onFailed={(reason) => void closeStop(() => api.failDelivery(next.delivery.id, reason))} />
      )}
      {started && deliveries.data && !next && (
        <Card icon="done" title="Todas as paradas encerradas">
          <p className="block">Conclua a rota para avisar a operação e liberar o veículo.</p>
          <button type="button" className="primary driver-action" disabled={action.busy} onClick={() => void changePlan('complete')}>
            Concluir rota
          </button>
        </Card>
      )}

      {later.length > 0 && (
        <Card icon="late" title={started ? 'Depois' : 'Paradas'}>
          {later.map(({ delivery, position, arrival }) => {
            const content = (
              <>
                <span className={`stop-number${delivery.priority === 'HIGH' ? ' urgent' : ''}`}>{position}</span>
                <span className="row-text">
                  <strong>{delivery.description}</strong><span className="muted small">{delivery.deliveryAddress}</span>
                </span>
                {arrival && <strong>{formatTime(arrival)}</strong>}
              </>
            );
            return started ? (
              <button key={delivery.id} type="button" className="row" title="Atender esta parada agora" onClick={() => choose(delivery.id)}>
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
    </>
  );
}

function RouteOnMap({ planId, stops }: { planId: string; stops: Delivery[] }) {
  const depot = useAsync(() => api.depot(), []);
  const path = useAsync(() => api.routePlanPath(planId), [planId]);
  return (
    <div className="map-section">
      <ErrorMessage message={depot.error} />
      {depot.data ? (
        <Suspense fallback={<div className="route-map" />}><RouteMap depot={depot.data} stops={stops} path={path.data} /></Suspense>
      ) : <div className="route-map" />}
      <p className="muted small"><RouteSource path={path.data} /></p>
    </div>
  );
}

interface NextStopProps {
  delivery: Delivery;
  position: number;
  arrival: string | null;
  busy: boolean;
  onDelivered: (receivedBy: string, signature: string | null) => void;
  onFailed: (reason: FailureReason) => void;
}

function NextStop({ delivery, position, arrival, busy, onDelivered, onFailed }: NextStopProps) {
  // Encerrar uma parada não tem volta, por isso um toque só não basta.
  const [closing, setClosing] = useState<'delivered' | 'failed' | null>(null);
  const [receivedBy, setReceivedBy] = useState('');
  const [signature, setSignature] = useState('');

  return (
    <Card icon="plan" title="Próxima parada" className="next-stop" aside={delivery.priority === 'HIGH' && <span className="tag-urgent">Urgente</span>}>
      <div className="block">
        <div className="next-stop-title">
          <span className={`stop-number${delivery.priority === 'HIGH' ? ' urgent' : ''}`}>{position}</span>
          <h3>{delivery.description}</h3>
          {arrival && <strong className="figure">{formatTime(arrival)}</strong>}
        </div>
        <p>{delivery.deliveryAddress}</p>
        <p className="muted">
          Entregar das {formatTime(delivery.windowStart)} às {formatTime(delivery.windowEnd)}, {formatKg(delivery.weightKg)}
        </p>
      </div>
      {closing === null && (
        <div className="next-stop-actions">
          <a className="button wide" target="_blank" rel="noreferrer"
             href={`https://www.google.com/maps/dir/?api=1&destination=${delivery.deliveryLatitude},${delivery.deliveryLongitude}`}>
            <Icon name="navigate" />Abrir no GPS
          </a>
          <button type="button" className="primary" onClick={() => setClosing('delivered')}>Entregue</button>
          <button type="button" onClick={() => setClosing('failed')}>Não entregue</button>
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
          <button type="submit" className="primary" disabled={busy}>Confirmar</button>
          <button type="button" disabled={busy} onClick={() => setClosing(null)}>Voltar</button>
        </form>
      )}
      {closing === 'failed' && (
        <div className="next-stop-actions" role="group" aria-label="Motivo do insucesso">
          <p className="wide">Por que não foi possível entregar?</p>
          {(Object.entries(failureReasonLabels) as [FailureReason, string][]).map(([reason, label]) => (
            <button key={reason} type="button" disabled={busy} onClick={() => onFailed(reason)}>{label}</button>
          ))}
          <button type="button" className="link wide" disabled={busy} onClick={() => setClosing(null)}>Voltar</button>
        </div>
      )}
    </Card>
  );
}
