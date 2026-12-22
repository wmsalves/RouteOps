import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Depot } from '../api/types';

interface LocationPickerProps {
  depot: Depot;
  position: [number, number] | null;
  onPick: (latitude: number, longitude: number) => void;
}

/** Marca o destino com um clique no mapa, para ninguém precisar descobrir coordenadas. */
export default function LocationPicker({ depot, position, onPick }: LocationPickerProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  // O clique já está à vista; uma posição vinda de fora, como a da busca, precisa ser trazida para a tela.
  const clicked = useRef('');
  const pick = useRef(onPick);
  pick.current = onPick;
  const start = useRef(position ?? [depot.latitude, depot.longitude]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current).setView(start.current as [number, number], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    instance.on('click', ({ latlng }) => {
      // O mapa se repete para os lados; wrap devolve a longitude ao intervalo que a API aceita.
      const { lat, lng } = latlng.wrap();
      const [latitude, longitude] = [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
      clicked.current = `${latitude},${longitude}`;
      pick.current(latitude, longitude);
    });
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  const [latitude, longitude] = position ?? [null, null];
  useEffect(() => {
    if (!map.current) return;
    marker.current?.remove();
    marker.current = null;
    if (latitude === null || longitude === null) return;
    if (clicked.current !== `${latitude},${longitude}`) {
      map.current.setView([latitude, longitude], Math.max(map.current.getZoom(), 15));
    }
    marker.current = L.marker([latitude, longitude], {
      icon: L.divIcon({ className: 'map-stop', iconSize: [24, 24] }), keyboard: false, alt: 'Destino',
    }).addTo(map.current);
  }, [latitude, longitude]);

  return <div className="location-picker" ref={container} role="region" aria-label="Mapa para marcar o destino" />;
}
