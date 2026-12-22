import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Depot } from '../api/types';

const DEPOT_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" '
  + 'stroke-linejoin="round" aria-hidden="true"><path d="M3 21V9l9-5 9 5v12M8 21v-8h8v8"/></svg>';

export function streetTiles(): L.TileLayer {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
}

/** O Leaflet trata strings como HTML; um elemento com texto impede que uma descrição vire código na página. */
export function textContent(text: string): HTMLElement {
  const element = document.createElement('span');
  element.textContent = text;
  return element;
}

export function depotMarker(depot: Depot): L.Marker {
  return L.marker([depot.latitude, depot.longitude], {
    icon: L.divIcon({ className: 'map-depot', html: DEPOT_ICON, iconSize: [34, 34] }), keyboard: false, alt: depot.name,
  }).bindTooltip(textContent(depot.name));
}
