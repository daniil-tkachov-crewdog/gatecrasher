// Client for /api/admin. The admin token lives in sessionStorage (cleared when the tab closes), separate from user sign-in.
const KEY = 'gc-admin-token';

export const adminToken = {
  get: () => sessionStorage.getItem(KEY),
  set: (t: string) => sessionStorage.setItem(KEY, t),
  clear: () => sessionStorage.removeItem(KEY),
};

export class AdminApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = adminToken.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  const res = await fetch(`/api/admin${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new AdminApiError(res.status, (body as { error?: string } | null)?.error ?? res.statusText);
  return body as T;
}

export type UserPlan = 'freemium' | 'pro' | 'custom';

export interface AdminUser {
  id: string;
  plan: UserPlan;
  email: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
}

export const adminApi = {
  login: (username: string, password: string) =>
    call<{ token: string; expiresAt: number }>('/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: () => call<{ username: string }>('/me'),
  users: () => call<AdminUser[]>('/users'),
};
