// Time limits for every browser page call. A page that does not load or answer in time is given up and the workflow
// moves on to the next page: one frozen website must never hang the run.
import type { Page } from 'playwright-core';

/** Most time a page may take to load (open an address, a click that loads, waiting for it to settle). */
export const PAGE_LOAD_MS = 10_000;
/** Most time reading one page may take (all its frames together). */
export const PAGE_READ_MS = 15_000;
/** Most time one small page call may take (a check, a click, typing into a field). */
export const PAGE_CALL_MS = 5_000;

export class PageTimeoutError extends Error {
  constructor(what: string, ms: number) {
    super(`${what}: the page did not respond in ${Math.round(ms / 1000)} s`);
    this.name = 'PageTimeoutError';
  }
}

export const isPageTimeout = (err: unknown): err is PageTimeoutError => err instanceof PageTimeoutError;

/** Rejects with PageTimeoutError when `p` takes longer than `ms`. The late result or error of `p` is ignored. */
export function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new PageTimeoutError(what, ms)), Math.max(1, ms));
  });
  p.catch(() => undefined);
  return Promise.race([p, timer]).finally(() => clearTimeout(t));
}

/**
 * After a page stopped responding: clears the tab (blank page). If even that does not answer, closes the page so the
 * next ctx.page() opens a fresh one. Returns true when the page was closed. Never throws.
 */
export async function recoverPage(page: Page): Promise<boolean> {
  const cleared = await withTimeout(page.goto('about:blank', { timeout: PAGE_CALL_MS }), PAGE_CALL_MS + 1_000, 'Clear the tab').then(
    () => true,
    () => false,
  );
  if (cleared) return false;
  await withTimeout(page.close({ runBeforeUnload: false }), PAGE_CALL_MS, 'Close the tab').catch(() => undefined);
  return true;
}
