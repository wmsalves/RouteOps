export type Role = 'ADMIN' | 'OPERATOR' | 'DRIVER';
export type DeliveryStatus = 'CREATED' | 'PLANNED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';
export type DeliveryPriority = 'LOW' | 'NORMAL' | 'HIGH';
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
  pickupAddress: string;
  pickupLatitude: number;
  pickupLongitude: number;
  deliveryAddress: string;
  deliveryLatitude: number;
  deliveryLongitude: number;
  priority: DeliveryPriority;
}

export interface Delivery extends DeliveryDetails {
  id: string;
  status: DeliveryStatus;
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
  createdAt: string;
}

export interface RoutePlan {
  id: string;
  driverId: string;
  vehicleId: string;
  plannedDate: string;
  deliveryIds: string[];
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

export interface User {
  id: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
}
