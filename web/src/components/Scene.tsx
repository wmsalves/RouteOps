import pickup from '../assets/scene/pickup.webp';
import scene from '../assets/scene/scene.webp';
import truck from '../assets/scene/truck.webp';
import van from '../assets/scene/van.webp';
import { vehicleKind, type VehicleKind } from '../rules';

const vehicleImages: Record<VehicleKind, string> = { pickup, truck, van };

/** Ilustração da operação, usada dentro de um cartão. Não representa posições reais: para isso existe o mapa. */
export function Scene() {
  return <img className="scene" src={scene} width={1280} height={800} alt="" />;
}

export function VehicleImage({ model }: { model: string }) {
  return <img className="vehicle-image" src={vehicleImages[vehicleKind(model)]} width={480} height={300} alt="" />;
}
