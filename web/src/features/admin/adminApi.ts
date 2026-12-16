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
  /** Applications submitted with the extension this month. */
  submittedThisMonth: number;
  email: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
}

export interface StepScript {
  path: string;
  original: string;
  saved: { code: string; savedAt: string } | null;
}

export interface AdminAiKeyInfo {
  keySet: boolean;
  maskedKey: string;
  status: 'missing' | 'checking' | 'connected' | 'invalid' | 'unverified';
  message: string;
}

/** The server's AI keys, masked, with the last check: OpenAI (AI_API_KEY) at the top level, Gemini (GEMINI_API_KEY). */
export interface AdminAiInfo extends AdminAiKeyInfo {
  gemini: AdminAiKeyInfo;
  /** OpenAI models, then Gemini models. */
  models: string[];
}

import type { UiConfig, UiPageId } from '@gatecrasher/scripts/contracts';

const put = <T>(path: string, body: unknown) => call<T>(path, { method: 'PUT', body: JSON.stringify(body) });

export const adminApi = {
  login: (username: string, password: string) =>
    call<{ token: string; expiresAt: number }>('/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: () => call<{ username: string }>('/me'),
  users: () => call<AdminUser[]>('/users'),
  setPlan: (id: string, plan: 'freemium' | 'pro') => call<{ plan: UserPlan }>(`/users/${encodeURIComponent(id)}/plan`, { method: 'PUT', body: JSON.stringify({ plan }) }),
  ai: () => call<AdminAiInfo>('/ai'),
  checkAi: () => call<AdminAiInfo>('/ai/check', { method: 'POST' }),
  stepSettings: <T>(step: string) => call<T>(`/workflow/${step}/settings`),
  saveStepSettings: <T>(step: string, value: T) => put<T>(`/workflow/${step}/settings`, value),
  stepScripts: (step: string) => call<StepScript[]>(`/workflow/${step}/scripts`),
  saveStepScript: (step: string, path: string, code: string) => put<StepScript[]>(`/workflow/${step}/scripts`, { path, code }),
  /** Admin → UI: the whole website config. */
  ui: () => call<UiConfig>('/ui'),
  /** Saves one page. content undefined = keep the saved content, null = back to the defaults. */
  saveUiPage: (id: UiPageId, page: { hidden: boolean; content?: unknown }) => put<UiConfig>(`/ui/pages/${id}`, page),
};
