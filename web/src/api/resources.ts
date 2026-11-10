import { queryString, request } from './client';
import type {
  Delivery,
  DeliveryDetails,
  DeliveryPriority,
  DeliveryStatus,
  Driver,
  Page,
  Role,
  RoutePlan,
  RouteSuggestion,
  User,
  Vehicle,
} from './types';

const MAX_PAGE_SIZE = 100;

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string }>('/api/v1/auth/login', { method: 'POST', body: { email, password } }),

  listDeliveries: (params: { page?: number; size?: number; status?: DeliveryStatus | ''; priority?: DeliveryPriority | '' }) =>
    request<Page<Delivery>>(`/api/v1/deliveries${queryString(params)}`),
  createDelivery: (details: DeliveryDetails) =>
    request<Delivery>('/api/v1/deliveries', { method: 'POST', body: details }),
  updateDelivery: (id: string, details: DeliveryDetails, version: number) =>
    request<Delivery>(`/api/v1/deliveries/${id}`, { method: 'PUT', body: { ...details, version } }),
  changeDeliveryStatus: (id: string, status: DeliveryStatus) =>
    request<Delivery>(`/api/v1/deliveries/${id}/status`, { method: 'PATCH', body: { status } }),
  cancelDelivery: (id: string) => request<Delivery>(`/api/v1/deliveries/${id}/cancel`, { method: 'POST' }),
  allDeliveries: () => request<Page<Delivery>>(`/api/v1/deliveries${queryString({ size: MAX_PAGE_SIZE })}`),

  listDrivers: (page = 0, size = MAX_PAGE_SIZE) =>
    request<Page<Driver>>(`/api/v1/drivers${queryString({ page, size })}`),
  createDriver: (body: { userId: string; name: string; licenseNumber: string }) =>
    request<Driver>('/api/v1/drivers', { method: 'POST', body }),

  listVehicles: (page = 0, size = MAX_PAGE_SIZE) =>
    request<Page<Vehicle>>(`/api/v1/vehicles${queryString({ page, size })}`),
  createVehicle: (body: { plate: string; model: string }) =>
    request<Vehicle>('/api/v1/vehicles', { method: 'POST', body }),

  listRoutePlans: (page = 0, size = 20) =>
    request<Page<RoutePlan>>(`/api/v1/route-plans${queryString({ page, size })}`),
  createRoutePlan: (body: { driverId: string; vehicleId: string; plannedDate: string; deliveryIds: string[] }) =>
    request<RoutePlan>('/api/v1/route-plans', { method: 'POST', body }),
  suggestRouteOrder: (deliveryIds: string[]) =>
    request<RouteSuggestion>('/api/v1/route-plans/route-suggestions', { method: 'POST', body: { deliveryIds } }),
  runRoutePlanAction: (id: string, action: 'start' | 'complete' | 'cancel') =>
    request<RoutePlan>(`/api/v1/route-plans/${id}/${action}`, { method: 'POST' }),

  createUser: (body: { email: string; password: string; role: Role }) =>
    request<User>('/api/v1/users', { method: 'POST', body }),
  listUsers: (params: { page?: number; size?: number; role?: Role }) =>
    request<Page<User>>(`/api/v1/users${queryString(params)}`),
  driverUsers: () => request<Page<User>>(`/api/v1/users${queryString({ role: 'DRIVER', size: MAX_PAGE_SIZE })}`),
  setUserActive: (id: string, active: boolean) =>
    request<User>(`/api/v1/users/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' }),
  resetUserPassword: (id: string, password: string) =>
    request<User>(`/api/v1/users/${id}/password`, { method: 'PUT', body: { password } }),
  changeOwnPassword: (currentPassword: string, newPassword: string) =>
    request<User>('/api/v1/users/me/password', { method: 'PUT', body: { currentPassword, newPassword } }),
};
