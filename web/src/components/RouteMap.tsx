import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Delivery } from '../api/types';
import { routeLine } from '../rules';

const PICKUP_COLOR = '#5d6b7c';
const ROUTE_COLOR = '#1f5fbf';

function dropoffIcon(position: number) {
  return L.divIcon({
    className: 'map-stop',
    html: String(position),
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

/** O Leaflet trata strings como HTML; um elemento com texto impede que uma descrição vire código na página. */
function textContent(text: string): HTMLElement {
  const element = document.createElement('span');
  element.textContent = text;
  return element;
}

/** Desenha as paradas na ordem recebida. As linhas são retas, não o trajeto pelas ruas. */
export default function RouteMap({ deliveries }: { deliveries: Delivery[] }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    map.current = instance;
    layers.current = L.layerGroup().addTo(instance);
    return () => {
      instance.remove();
      map.current = null;
      layers.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    const group = layers.current;
    if (!instance || !group) return;
    group.clearLayers();

    const line = routeLine(deliveries);
    if (line.length === 0) {
      instance.setView([0, 0], 1);
      return;
    }
    L.polyline(line, { color: ROUTE_COLOR, weight: 3, opacity: 0.8 }).addTo(group);
    deliveries.forEach((delivery, index) => {
      L.circleMarker([delivery.pickupLatitude, delivery.pickupLongitude], { radius: 5, color: PICKUP_COLOR, fillOpacity: 1 })
        .bindTooltip(textContent(`Coleta: ${delivery.description}`))
        .addTo(group);
      L.marker([delivery.deliveryLatitude, delivery.deliveryLongitude], { icon: dropoffIcon(index + 1) })
        .bindTooltip(textContent(`${index + 1}. ${delivery.description}`))
        .addTo(group);
    });
    instance.fitBounds(L.latLngBounds(line), { padding: [24, 24], maxZoom: 15 });
  }, [deliveries]);

  return <div className="route-map" ref={container} role="img" aria-label="Mapa com as paradas da rota" />;
}
