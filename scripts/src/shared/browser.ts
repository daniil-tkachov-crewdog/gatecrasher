// Headless Chromium for server-side work (the user's Browser tab, career page crawling, PDF rendering). Path from
// CHROMIUM_PATH if set, otherwise Playwright's own installed browser. Started with low-memory flags: the server runs
// in a 512 MB container shared with Node.
import type { Browser } from 'playwright-core';

/** Chromium flags that keep its memory low: few renderer processes, no site isolation, small JS heaps, no GPU / cache. */
export const LOW_MEMORY_ARGS = [
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--disable-extensions',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-sync',
  '--mute-audio',
  '--no-first-run',
  '--renderer-process-limit=2',
  // No navigator.webdriver / "controlled by automated software" signs (see browser-identity.ts).
  '--disable-blink-features=AutomationControlled',
  '--lang=en-GB',
  // HttpsUpgrades: plain-http sites open as they are (no hidden https retry that interrupts the page load).
  '--disable-features=site-per-process,IsolateOrigins,Translate,MediaRouter,OptimizationHints,HttpsUpgrades,HttpsFirstBalancedModeAutoEnable',
  '--disable-site-isolation-trials',
  '--js-flags=--max-old-space-size=160',
  '--disk-cache-size=1',
  '--media-cache-size=1',
];

let shared: Promise<Browser> | null = null;

/** One shared browser per process, started on first use and restarted if it crashed or was closed. */
export async function getBrowser(): Promise<Browser> {
  if (shared) {
    const b = await shared.catch(() => null);
    if (b?.isConnected()) return b;
  }
  shared = import('playwright-core').then(({ chromium }) =>
    chromium.launch({ headless: true, args: LOW_MEMORY_ARGS, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) }),
  );
  return shared;
}

/** Closes the browser (all its pages); the next getBrowser() starts a fresh one. Frees all of Chromium's memory. */
export async function closeBrowser(): Promise<void> {
  const b = await shared?.catch(() => null);
  shared = null;
  await b?.close().catch(() => undefined);
}

let slot: Promise<unknown> = Promise.resolve();

/** Runs background browser work (career page crawling) one page at a time across the whole server. */
export function withBrowserSlot<T>(fn: () => Promise<T>): Promise<T> {
  const next = slot.then(fn, fn);
  slot = next.catch(() => undefined);
  return next;
}
