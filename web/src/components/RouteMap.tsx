import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Delivery, Depot, RoutePath } from '../api/types';
import { routeLine } from '../rules';

const ROUTE_COLOR = '#1f63c4';
const DEPOT_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" '
  + 'stroke-linejoin="round" aria-hidden="true"><path d="M3 21V9l9-5 9 5v12M8 21v-8h8v8"/></svg>';

function stopIcon(position: number | null, urgent: boolean) {
  const size = position === null ? 18 : 32;
  return L.divIcon({
    className: `map-stop${position === null ? ' map-stop-waiting' : ''}${urgent ? ' map-stop-urgent' : ''}`,
    html: position === null ? '' : String(position),
    iconSize: [size, size],
  });
}

/** O Leaflet trata strings como HTML; um elemento com texto impede que uma descrição vire código na página. */
function textContent(text: string): HTMLElement {
  const element = document.createElement('span');
  element.textContent = text;
  return element;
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

export default function RouteMap({ depot, stops, others = NONE, onToggle, path = null }: RouteMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);
  const framedPoints = useRef('');
  // Guardado em uma referência para trocar de função não obrigar a redesenhar o mapa.
  const toggle = useRef(onToggle);
  toggle.current = onToggle;

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    map.current = instance;
    layers.current = L.layerGroup().addTo(instance);
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
      layers.current = null;
      framedPoints.current = '';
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
      instance.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }

    group.clearLayers();
    const streets = path && !path.approximate ? path.points : null;
    const line = streets ?? routeLine(depot, stops);
    L.polyline(line, { color: '#fff', weight: 9, opacity: streets ? 1 : 0.7 }).addTo(group);
    L.polyline(line, { color: ROUTE_COLOR, weight: 5, dashArray: streets ? undefined : '2 10' }).addTo(group);
    L.marker([depot.latitude, depot.longitude], {
      icon: L.divIcon({ className: 'map-depot', html: DEPOT_ICON, iconSize: [34, 34] }), keyboard: false, alt: depot.name,
    }).bindTooltip(textContent(depot.name)).addTo(group);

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
