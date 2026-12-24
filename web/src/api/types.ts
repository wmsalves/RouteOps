export type Role = 'ADMIN' | 'OPERATOR' | 'DRIVER';
export type DemoRole = Exclude<Role, 'ADMIN'>;
export type DeliveryStatus = 'CREATED' | 'PLANNED' | 'IN_TRANSIT' | 'DELIVERED' | 'FAILED' | 'CANCELLED';
export type DeliveryPriority = 'LOW' | 'NORMAL' | 'HIGH';
export type FailureReason = 'RECIPIENT_ABSENT' | 'REFUSED' | 'ADDRESS_NOT_FOUND' | 'OTHER';
export type RoutePlanStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface DeliveryDetails {
  description: string;
  deliveryAddress: string;
  deliveryLatitude: number;
  deliveryLongitude: number;
  priority: DeliveryPriority;
  weightKg: number;
  /** Horário local, como "08:00:00". */
  windowStart: string;
  windowEnd: string;
}

/** O que o destinatário vê, sem login. */
export interface Tracking {
  description: string;
  status: DeliveryStatus;
  date: string | null;
  expectedFrom: string | null;
  expectedUntil: string | null;
  late: boolean;
  /** Nulo enquanto a rota não saiu. */
  stopsBefore: number | null;
  failureReason: FailureReason | null;
  newAttempt: boolean;
  finishedAt: string | null;
}

export interface ProofOfDelivery {
  receivedBy: string;
  /** Caminho SVG em um quadro de 300 por 120. */
  signature: string | null;
  deliveredAt: string;
}

export interface Delivery extends DeliveryDetails {
  id: string;
  status: DeliveryStatus;
  failureReason: FailureReason | null;
  rescheduledAs: string | null;
  /** Nulo também nas entregas encerradas antes de o comprovante existir. */
  proof: ProofOfDelivery | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface Driver {
  id: string;
  userId: string;
  name: string;
  licenseNumber: string;
  createdAt: string;
}

export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  capacityKg: number;
  createdAt: string;
}

export interface PlannedStop {
  deliveryId: string;
  plannedArrival: string | null;
  /** Calculado pela API, com a mesma regra do painel. */
  late: boolean;
}

export interface RoutePlan {
  id: string;
  driverId: string;
  vehicleId: string;
  plannedDate: string;
  deliveryIds: string[];
  stops: PlannedStop[];
  distanceKm: number | null;
  status: RoutePlanStatus;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface RouteSuggestion {
  deliveryIds: string[];
  originalDistanceKm: number;
  suggestedDistanceKm: number;
}

export interface RouteEstimate {
  distanceKm: number;
  loadKg: number;
  departure: string;
  finish: string;
  stops: { deliveryId: string; arrival: string; late: boolean }[];
  /** Verdadeiro quando os valores vêm da linha reta, e não das ruas. */
  approximate: boolean;
}

export interface RoutePath {
  /** Pares de latitude e longitude. */
  points: [number, number][];
  approximate: boolean;
}

export interface Depot {
  name: string;
  latitude: number;
  longitude: number;
}

export interface AddressMatch {
  label: string;
  latitude: number;
  longitude: number;
}

export interface StopOverview {
  deliveryId: string;
  description: string;
  address: string;
  plannedArrival: string | null;
  status: DeliveryStatus;
  late: boolean;
  failureReason: FailureReason | null;
  rescheduled: boolean;
}

export interface RouteOverview {
  planId: string;
  driverId: string;
  driverName: string;
  vehicleId: string;
  plate: string;
  vehicleModel: string;
  status: RoutePlanStatus;
  distanceKm: number | null;
  stops: StopOverview[];
}

export interface DailyOverview {
  date: string;
  /** Nulo quando o dia consultado não é hoje. */
  now: string | null;
  routes: RouteOverview[];
  waitingDeliveries: number;
  urgentWaitingDeliveries: number;
}

export interface User {
  id: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
}
