import type { ReactNode } from 'react';
import pickup from '../assets/scene/pickup.webp';
import sceneMobile from '../assets/scene/scene-mobile.webp';
import scene from '../assets/scene/scene.webp';
import truck from '../assets/scene/truck.webp';
import van from '../assets/scene/van.webp';
import { vehicleKind, type VehicleKind } from '../rules';

const vehicleImages: Record<VehicleKind, string> = { pickup, truck, van };

/** Cenário ilustrado atrás dos cartões. Não representa posições reais: para isso existe o mapa. */
export function Scene({ children }: { children?: ReactNode }) {
  return (
    <div className="scene">
      <picture>
        <source media="(max-width: 600px)" srcSet={sceneMobile} />
        <img src={scene} alt="" />
      </picture>
      {children}
    </div>
  );
}

export function VehicleImage({ model }: { model: string }) {
  return <img className="vehicle-image" src={vehicleImages[vehicleKind(model)]} width={480} height={300} alt="" />;
}
