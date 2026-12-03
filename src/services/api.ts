import type {
  Company,
  CompanyProductSetting,
  Order,
  OrderItem,
  Product,
  RecurringOrderConfig,
  SystemSettings,
  User,
} from '../../types';

const API_BASE = (import.meta as any).env?.VITE_API_URL || '/api';
const TOKEN_KEY = 'padaria_token_v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

let unauthorizedHandler: (() => void) | null = null;
export const onUnauthorized = (fn: () => void) => {
  unauthorizedHandler = fn;
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && path !== '/auth/login') {
    setToken(null);
    unauthorizedHandler?.();
  }
  if (!res.ok) {
    let message = `Erro ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // resposta sem corpo JSON
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  // auth
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('POST', '/auth/login', { email, password }),
  me: () => request<User>('GET', '/auth/me'),

  // settings
  getSettings: () => request<SystemSettings>('GET', '/settings'),
  saveSettings: (s: SystemSettings) => request<SystemSettings>('PUT', '/settings', s),

  // users
  listUsers: () => request<User[]>('GET', '/users'),
  createUser: (u: { name: string; email: string; role: 'admin' | 'user'; password: string }) =>
    request<User>('POST', '/users', u),
  deleteUser: (id: string) => request<void>('DELETE', `/users/${id}`),

  // products
  listProducts: () => request<Product[]>('GET', '/products'),
  createProduct: (p: Omit<Product, 'id'>) => request<Product>('POST', '/products', p),
  updateProduct: (p: Product) => request<Product>('PUT', `/products/${p.id}`, p),
  deleteProduct: (id: string) => request<void>('DELETE', `/products/${id}`),

  // companies
  listCompanies: () => request<Company[]>('GET', '/companies'),
  createCompany: (c: Omit<Company, 'id' | 'orders'>) => request<Company>('POST', '/companies', c),
  updateCompany: (c: Company) => request<Company>('PUT', `/companies/${c.id}`, c),
  deleteCompany: (id: string) => request<void>('DELETE', `/companies/${id}`),
  updateProductSettings: (id: string, productSettings: CompanyProductSetting[]) =>
    request<Company>('PUT', `/companies/${id}/product-settings`, { productSettings }),
  updateRecurringOrders: (id: string, recurringOrders: RecurringOrderConfig[]) =>
    request<Company>('PUT', `/companies/${id}/recurring-orders`, { recurringOrders }),

  // orders
  createOrder: (companyId: string, order: Omit<Order, 'id'>) =>
    request<Order>('POST', '/orders', { ...order, companyId }),
  deleteOrder: (id: string) => request<void>('DELETE', `/orders/${id}`),
  updateOrderSignature: (id: string, signature: string, type: 'seller' | 'buyer') =>
    request<Order>('PATCH', `/orders/${id}/signature`, { signature, type }),

  // production
  listSkippedDrafts: () => request<string[]>('GET', '/production/skipped'),
  confirmProduction: (p: {
    companyId: string;
    items: OrderItem[];
    date: string;
    period: 'morning' | 'afternoon';
    existingOrderId?: string;
  }) => request<Order>('POST', '/production/confirm', p),
  unconfirmProduction: (orderId: string) =>
    request<Order>('POST', '/production/unconfirm', { orderId }),
  skipProduction: (p: {
    companyId: string;
    orderId: string;
    period: 'morning' | 'afternoon';
    date: string;
    isDraft: boolean;
  }) => request<void>('DELETE', '/production/skip', p),

  // route
  getRouteCompletions: (date: string) =>
    request<{ completedIds: string[] }>('GET', `/route?date=${encodeURIComponent(date)}`),
  toggleRouteCompletion: (companyId: string, date: string) =>
    request<{ completedIds: string[] }>('POST', '/route/toggle', { companyId, date }),

  // NF-e
  confirmNfe: (p: {
    companyId: string;
    startDate: string;
    endDate: string;
    nfNumber: number;
    additionalInfo?: string;
  }) => request<{ nfNumber: number; nextNF: number; xml: string }>('POST', '/nfe/confirm', p),

  // admin
  resetData: () => request<void>('POST', '/admin/reset'),
};
