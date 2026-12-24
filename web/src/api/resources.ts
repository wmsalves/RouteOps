import { queryString, request } from './client';
import type {
  AddressMatch,
  DailyOverview,
  Delivery,
  DeliveryDetails,
  DeliveryPriority,
  DeliveryStatus,
  DemoRole,
  Depot,
  Driver,
  FailureReason,
  Page,
  Role,
  RouteEstimate,
  RoutePath,
  RoutePlan,
  RouteSuggestion,
  Tracking,
  User,
  Vehicle,
} from './types';

const MAX_PAGE_SIZE = 100;

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string }>('/api/v1/auth/login', { method: 'POST', body: { email, password }, anonymous: true }),
  renewSession: () => request<{ accessToken: string }>('/api/v1/auth/refresh', { method: 'POST', anonymous: true }),
  logout: () => request<void>('/api/v1/auth/logout', { method: 'POST', anonymous: true }),
  logoutOthers: () => request<void>('/api/v1/auth/logout-others', { method: 'POST' }),
  demoStatus: () => request<{ enabled: boolean }>('/api/v1/demo', { anonymous: true }),
  loginToDemo: (role: DemoRole) =>
    request<{ accessToken: string }>('/api/v1/demo/sessions', { method: 'POST', body: { role }, anonymous: true }),

  demoTracking: () => request<{ code: string }>('/api/v1/demo/tracking', { method: 'POST', anonymous: true }),

  trackingLink: (deliveryId: string) =>
    request<{ code: string }>(`/api/v1/deliveries/${deliveryId}/tracking-link`, { method: 'POST' }),
  track: (code: string) => request<Tracking>(`/api/v1/tracking/${encodeURIComponent(code)}`, { anonymous: true }),

  listDeliveries: (params: { page?: number; size?: number; status?: DeliveryStatus | ''; priority?: DeliveryPriority | '' }) =>
    request<Page<Delivery>>(`/api/v1/deliveries${queryString(params)}`),
  createDelivery: (details: DeliveryDetails) =>
    request<Delivery>('/api/v1/deliveries', { method: 'POST', body: details }),
  updateDelivery: (id: string, details: DeliveryDetails, version: number) =>
    request<Delivery>(`/api/v1/deliveries/${id}`, { method: 'PUT', body: { ...details, version } }),
  deliverDelivery: (id: string, receivedBy: string, signature: string | null = null, timeoutMs?: number) =>
    request<Delivery>(`/api/v1/deliveries/${id}/deliver`, { method: 'POST', body: { receivedBy, signature }, timeoutMs }),
  cancelDelivery: (id: string) => request<Delivery>(`/api/v1/deliveries/${id}/cancel`, { method: 'POST' }),
  failDelivery: (id: string, reason: FailureReason, timeoutMs?: number) =>
    request<Delivery>(`/api/v1/deliveries/${id}/fail`, { method: 'POST', body: { reason }, timeoutMs }),
  rescheduleDelivery: (id: string) => request<Delivery>(`/api/v1/deliveries/${id}/reschedule`, { method: 'POST' }),
  /** Percorre todas as páginas: uma entrega antiga na fila não pode ficar fora do planejamento. */
  allWaitingDeliveries: async (): Promise<Delivery[]> => {
    const waiting = new Map<string, Delivery>();
    for (let page = 0; ; page++) {
      const result = await api.listDeliveries({ page, size: MAX_PAGE_SIZE, status: 'CREATED' });
      result.content.forEach((delivery) => waiting.set(delivery.id, delivery));
      if (result.last) return [...waiting.values()];
    }
  },

  overview: (date?: string) => request<DailyOverview>(`/api/v1/dashboard${queryString({ date })}`),
  searchAddress: (query: string) => request<AddressMatch[]>(`/api/v1/addresses${queryString({ query })}`),
  depot: () => request<Depot>('/api/v1/depot'),

  listDrivers: (page = 0, size = MAX_PAGE_SIZE) =>
    request<Page<Driver>>(`/api/v1/drivers${queryString({ page, size })}`),
  createDriver: (body: { userId: string; name: string; licenseNumber: string }) =>
    request<Driver>('/api/v1/drivers', { method: 'POST', body }),

  listVehicles: (page = 0, size = MAX_PAGE_SIZE) =>
    request<Page<Vehicle>>(`/api/v1/vehicles${queryString({ page, size })}`),
  createVehicle: (body: { plate: string; model: string; capacityKg: number }) =>
    request<Vehicle>('/api/v1/vehicles', { method: 'POST', body }),

  listRoutePlans: (page = 0, size = 20, timeoutMs?: number) =>
    request<Page<RoutePlan>>(`/api/v1/route-plans${queryString({ page, size })}`, { timeoutMs }),
  createRoutePlan: (body: { driverId: string; vehicleId: string; plannedDate: string; deliveryIds: string[] }) =>
    request<RoutePlan>('/api/v1/route-plans', { method: 'POST', body }),
  routePlanDeliveries: (id: string, timeoutMs?: number) =>
    request<Delivery[]>(`/api/v1/route-plans/${id}/deliveries`, { timeoutMs }),
  routePlanPath: (id: string) => request<RoutePath>(`/api/v1/route-plans/${id}/path`),
  routePath: (deliveryIds: string[]) =>
    request<RoutePath>('/api/v1/route-plans/paths', { method: 'POST', body: { deliveryIds } }),
  estimateRoute: (deliveryIds: string[]) =>
    request<RouteEstimate>('/api/v1/route-plans/estimates', { method: 'POST', body: { deliveryIds } }),
  suggestRouteOrder: (deliveryIds: string[]) =>
    request<RouteSuggestion>('/api/v1/route-plans/route-suggestions', { method: 'POST', body: { deliveryIds } }),
  runRoutePlanAction: (id: string, action: 'start' | 'complete' | 'cancel', timeoutMs?: number) =>
    request<RoutePlan>(`/api/v1/route-plans/${id}/${action}`, { method: 'POST', timeoutMs }),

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
