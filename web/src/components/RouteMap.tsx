import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { Delivery, Depot, RoutePath } from '../api/types';
import { routeLine } from '../rules';
import { depotMarker, streetTiles, textContent } from './streets';

const ROUTE_COLOR = '#ff6a13';

function stopIcon(position: number | null, urgent: boolean) {
  const size = position === null ? 18 : 32;
  return L.divIcon({
    className: `map-stop${position === null ? ' map-stop-waiting' : ''}${urgent ? ' map-stop-urgent' : ''}`,
    html: position === null ? '' : String(position),
    iconSize: [size, size],
  });
}

interface RouteMapProps {
  depot: Depot;
  /** Paradas na ordem de atendimento. */
  stops: Delivery[];
  /** Entregas mostradas no mapa mas fora da rota. */
  others?: Delivery[];
  onToggle?: (deliveryId: string) => void;
  /** Traçado pelas ruas; sem ele, o mapa liga as paradas com linhas retas tracejadas. */
  path?: RoutePath | null;
}

const NONE: Delivery[] = [];

const FRAME_OPTIONS: L.FitBoundsOptions = { padding: [36, 36], maxZoom: 14, animate: false };

export default function RouteMap({ depot, stops, others = NONE, onToggle, path = null }: RouteMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);
  const framedPoints = useRef('');
  const frame = useRef<L.LatLngBounds | null>(null);
  // Guardado em uma referência para trocar de função não obrigar a redesenhar o mapa.
  const toggle = useRef(onToggle);
  toggle.current = onToggle;

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current);
    streetTiles().addTo(instance);
    map.current = instance;
    layers.current = L.layerGroup().addTo(instance);
    let hidden = container.current.clientWidth === 0;
    const resize = new ResizeObserver(([entry]) => {
      const appeared = hidden && entry.contentRect.width > 0;
      hidden = entry.contentRect.width === 0;
      instance.invalidateSize();
      // Enquadrar um mapa escondido dá um zoom sem sentido; refaz a conta quando ele aparece.
      if (appeared && frame.current) instance.fitBounds(frame.current, FRAME_OPTIONS);
    });
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
      layers.current = null;
      framedPoints.current = '';
      frame.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    const group = layers.current;
    if (!instance || !group) return;

    const all = [...stops, ...others];
    // Reenquadra só quando os pontos mudam: incluir ou reordenar uma parada não pode mover o mapa sob o cursor.
    const points = [depot.latitude, depot.longitude, ...all.map((delivery) => delivery.id).sort()].join();
    if (points !== framedPoints.current) {
      framedPoints.current = points;
      const bounds = L.latLngBounds([[depot.latitude, depot.longitude]]);
      all.forEach((delivery) => bounds.extend([delivery.deliveryLatitude, delivery.deliveryLongitude]));
      frame.current = bounds;
      instance.fitBounds(bounds, FRAME_OPTIONS);
    }

    group.clearLayers();
    const streets = path && !path.approximate ? path.points : null;
    const line = streets ?? routeLine(depot, stops);
    L.polyline(line, { color: '#fff', weight: 9, opacity: streets ? 1 : 0.7 }).addTo(group);
    L.polyline(line, { color: ROUTE_COLOR, weight: 5, dashArray: streets ? undefined : '2 10' }).addTo(group);
    depotMarker(depot).addTo(group);

    const draw = (delivery: Delivery, position: number | null) => {
      const label = `${position === null ? '' : `${position}. `}${delivery.description}, ${delivery.deliveryAddress}`;
      const interactive = Boolean(toggle.current);
      L.marker([delivery.deliveryLatitude, delivery.deliveryLongitude], {
        icon: stopIcon(position, delivery.priority === 'HIGH'),
        keyboard: interactive,
        alt: label,
        zIndexOffset: position === null ? 0 : 500,
      })
        .bindTooltip(textContent(label), { direction: 'top', offset: [0, -14] })
        .on('click', () => toggle.current?.(delivery.id))
        .addTo(group);
    };
    others.forEach((delivery) => draw(delivery, null));
    stops.forEach((delivery, index) => draw(delivery, index + 1));
  }, [depot, stops, others, path]);

  return <div className="route-map" ref={container} role="region" aria-label="Mapa da rota" />;
}
