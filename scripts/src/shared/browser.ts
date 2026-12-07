// Headless Chromium for server-side work (PDF rendering now; job pages later). Path from CHROMIUM_PATH if set,
// otherwise Playwright's own installed browser.
import type { Browser } from 'playwright-core';

let shared: Promise<Browser> | null = null;

/** One shared browser per process, started on first use and restarted if it crashed. */
export async function getBrowser(): Promise<Browser> {
  if (shared) {
    const b = await shared.catch(() => null);
    if (b?.isConnected()) return b;
  }
  shared = import('playwright-core').then(({ chromium }) =>
    chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) }),
  );
  return shared;
}

export async function closeBrowser(): Promise<void> {
  const b = await shared?.catch(() => null);
  shared = null;
  await b?.close();
}
