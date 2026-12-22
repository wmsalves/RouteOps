import pickup from '../assets/vehicles/pickup.webp';
import truck from '../assets/vehicles/truck.webp';
import van from '../assets/vehicles/van.webp';
import { vehicleKind, type VehicleKind } from '../rules';

const vehicleImages: Record<VehicleKind, string> = { pickup, truck, van };

export function VehicleImage({ model }: { model: string }) {
  return <img className="vehicle-image" src={vehicleImages[vehicleKind(model)]} width={480} height={300} alt="" />;
}
