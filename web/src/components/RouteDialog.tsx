import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { api } from '../api/resources';
import type { RouteOverview } from '../api/types';
import { failureReasonLabels, formatKm, formatTime } from '../labels';
import { deliveredCount, stopMarks, stopState, stopStateLabels } from '../overview';
import { useAsync } from '../useAsync';
import { ErrorMessage, LoadError } from './common';
import { Icon } from './Icon';
import { RouteSource } from './RouteSource';
import { StopNumber, StopPills } from './StopNumber';
import { VehicleImage } from './VehicleImage';

const RouteMap = lazy(() => import('./RouteMap'));

interface RouteDialogProps {
  route: RouteOverview;
  busy: boolean;
  error: string | null;
  onReschedule: (deliveryId: string) => void;
  onClose: () => void;
}

/** Detalhes de uma rota do dia: o trajeto real no mapa e a situação de cada parada. */
export function RouteDialog({ route, busy, error, onReschedule, onClose }: RouteDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const map = useAsync(async () => {
    const [depot, deliveries] = await Promise.all([api.depot(), api.routePlanDeliveries(route.planId)]);
    return { depot, deliveries };
  }, [route.planId]);
  // Separado do restante para o mapa aparecer com linhas retas enquanto o trajeto não chega.
  const path = useAsync(() => api.routePlanPath(route.planId), [route.planId]);

  const marks = useMemo(() => stopMarks(route.status, route.stops), [route]);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="route-dialog" aria-labelledby="route-dialog-title" onClose={onClose}
            onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div className="route-dialog-body">
        <header>
          <VehicleImage model={route.vehicleModel} />
          <div>
            <h2 id="route-dialog-title">{route.driverName}</h2>
            <p className="muted">
              {route.vehicleModel} {route.plate}{route.distanceKm !== null && `, ${formatKm(route.distanceKm)}`}
            </p>
            <p>{deliveredCount(route)} de {route.stops.length} entregues</p>
          </div>
          <button type="button" className="icon-button" aria-label="Fechar" onClick={() => dialog.current?.close()}>
            <Icon name="close" size={22} />
          </button>
        </header>
        <ErrorMessage message={error} />
        <LoadError loads={[map]} />
        <div className="route-dialog-columns">
          <div className="map-section">
            {map.data ? (
              <Suspense fallback={<div className="route-map" />}>
                <RouteMap depot={map.data.depot} stops={map.data.deliveries} path={path.data} marks={marks} />
              </Suspense>
            ) : <div className="route-map" />}
            <p className="muted small"><RouteSource path={path.data} /></p>
          </div>
          <ol className="day-stops">
            {/* O atraso aparece no selo, ao lado da situação da entrega. */}
            {route.stops.map((stop, index) => {
              const mark = marks[stop.deliveryId];
              return (
                <li key={stop.deliveryId}>
                  <StopNumber position={index + 1} mark={mark} />
                  <div className="stop-text">
                    <strong>{stop.description}</strong>
                    <span className="muted">{stop.address}</span>
                    <span className={mark.state === 'failed' ? 'late-text' : 'muted'}>
                      {stop.failureReason ? failureReasonLabels[stop.failureReason] : stopStateLabels[stopState({ ...stop, late: false })]}
                      {stop.plannedArrival && `, previsão ${formatTime(stop.plannedArrival)}`}
                    </span>
                    <StopPills mark={mark} />
                    {stop.status === 'FAILED' && !stop.rescheduled && (
                      <button type="button" disabled={busy} onClick={() => onReschedule(stop.deliveryId)}>Reagendar</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </dialog>
  );
}
