// Shared account overview (name, email, plan, tokens, stats): read by the Account page and the token counter.
import { useEffect, useSyncExternalStore } from 'react';
import { api, type AccountOverview } from '../../lib/api';

let current: AccountOverview | null = null;
let error: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setAccount(next: AccountOverview | null): void {
  current = next;
  emit();
}

export async function refreshAccount(): Promise<void> {
  try {
    current = await api.account.overview();
    error = null;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The account overview; loads it on first use. */
export function useAccount(): { account: AccountOverview | null; error: string | null } {
  const account = useSyncExternalStore(subscribe, () => current);
  const err = useSyncExternalStore(subscribe, () => error);
  useEffect(() => {
    void refreshAccount();
  }, []);
  return { account, error: err };
}
