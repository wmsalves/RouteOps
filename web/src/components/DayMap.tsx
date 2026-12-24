import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/resources';
import type { RouteOverview, RoutePath } from '../api/types';
import { describeMark, isUrgentStop, nextStopIndex, routePulse, routePulseLabels, stopMarks, type RoutePulse } from '../overview';
import { routeLine } from '../rules';
import { useAsync } from '../useAsync';
import { depotMarker, streetTiles, textContent } from './streets';

/** Só o que ainda pede atenção fica escuro. A etiqueta do motorista é que diz quem está atrasado. */
const COLORS: Record<RoutePulse, string> = {
  'on-time': '#171717',
  late: '#171717',
  waiting: '#171717',
  finished: '#8a8a8a',
};

const LATE_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ff9a5c" stroke-width="2.4" '
  + 'stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/></svg>';

interface DayMapProps {
  routes: RouteOverview[];
  onOpen: (planId: string) => void;
}

/** Todas as rotas do dia. A etiqueta de cada motorista fica na próxima parada, porque o sistema não rastreia o veículo. */
export default function DayMap({ routes, onOpen }: DayMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);
  const open = useRef(onOpen);
  open.current = onOpen;
  const [paths, setPaths] = useState<Record<string, RoutePath>>({});
  const planIds = routes.map((route) => route.planId).join();

  const places = useAsync(async () => {
    const ids = planIds.split(',').filter(Boolean);
    const [depot, ...deliveries] = await Promise.all([api.depot(), ...ids.map((id) => api.routePlanDeliveries(id))]);
    return { depot, deliveries: Object.fromEntries(ids.map((id, index) => [id, deliveries[index]])) };
  }, [planIds]);

  // Um trajeto por vez: o servidor de rotas público aceita uma consulta por segundo.
  useEffect(() => {
    let current = true;
    void (async () => {
      for (const id of planIds.split(',').filter(Boolean)) {
        const path = await api.routePlanPath(id).catch(() => null);
        if (!current) return;
        if (path) setPaths((known) => ({ ...known, [id]: path }));
      }
    })();
    return () => { current = false; };
  }, [planIds]);

  useEffect(() => {
    if (!container.current) return;
    // Sem zoom pela roda nem arraste com o dedo: o mapa está no meio de uma página que rola.
    const instance = L.map(container.current, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomSnap: 0.25 });
    streetTiles().addTo(instance);
    instance.attributionControl.addAttribution('Trajetos: <a href="https://project-osrm.org">OSRM</a>');
    map.current = instance;
    layers.current = L.layerGroup().addTo(instance);
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
      layers.current = null;
    };
  }, []);

  const data = places.data;
  useEffect(() => {
    if (!map.current || !data) return;
    const bounds = L.latLngBounds([[data.depot.latitude, data.depot.longitude]]);
    Object.values(data.deliveries).flat().forEach((stop) => bounds.extend([stop.deliveryLatitude, stop.deliveryLongitude]));
    map.current.fitBounds(bounds, { padding: [34, 34], maxZoom: 14 });
  }, [data]);

  useEffect(() => {
    const group = layers.current;
    if (!group || !data) return;
    group.clearLayers();
    for (const route of routes) {
      const deliveries = data.deliveries[route.planId];
      if (!deliveries) continue;
      const pulse = routePulse(route);
      const color = COLORS[pulse];
      const path = paths[route.planId];
      const streets = path && !path.approximate ? path.points : null;
      const line = streets ?? routeLine(data.depot, deliveries);
      L.polyline(line, { color: '#fff', weight: 8 }).on('click', () => open.current(route.planId)).addTo(group);
      L.polyline(line, { color, weight: 4, dashArray: streets ? undefined : '2 8' })
        .bindTooltip(textContent(`${route.driverName}: ${routePulseLabels[pulse]}`), { sticky: true })
        .on('click', () => open.current(route.planId)).addTo(group);

      const marks = stopMarks(route.status, route.stops);
      const next = nextStopIndex(route);
      deliveries.forEach((delivery, index) => {
        const mark = marks[delivery.id];
        const done = route.stops.find((stop) => stop.deliveryId === delivery.id)?.status === 'DELIVERED';
        L.circleMarker([delivery.deliveryLatitude, delivery.deliveryLongitude], {
          radius: 5, color: done ? '#fff' : color, weight: 2, fillColor: done ? color : '#fff', fillOpacity: 1,
        }).bindTooltip(textContent(`${index + 1}. ${delivery.description}. ${describeMark(mark, isUrgentStop(delivery.priority, mark))}`)).addTo(group);
      });
      const target = deliveries.find((delivery) => delivery.id === route.stops[next]?.deliveryId);
      if (!target) continue;
      const label = document.createElement('span');
      label.textContent = route.driverName.split(' ')[0];
      if (pulse === 'late') label.insertAdjacentHTML('afterbegin', LATE_ICON);
      L.marker([target.deliveryLatitude, target.deliveryLongitude], {
        icon: L.divIcon({ className: 'map-driver', html: label, iconSize: [0, 0] }),
        alt: `${route.driverName}, próxima parada: ${target.description}${pulse === 'late' ? ', rota atrasada' : ''}`,
      }).on('click', () => open.current(route.planId)).addTo(group);
    }
    depotMarker(data.depot).addTo(group);
  }, [routes, data, paths]);

  return <div className="route-map day-map" ref={container} role="region" aria-label="Mapa das rotas de hoje" />;
}
