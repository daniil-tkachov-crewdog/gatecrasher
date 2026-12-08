// Page actions for application forms, ported from Job Spammer core/browser/browserController.ts (Electron webview →
// Playwright): every frame of the page (cross-origin iframes included), typing like a real keyboard, and attaching
// files to upload fields searched in the page and all its iframes.
import type { Frame, Page } from 'playwright-core';

/** Every frame of the current page, main frame first (cross-origin iframes included). */
export function pageFrames(page: Page): Frame[] {
  const main = page.mainFrame();
  return [main, ...page.frames().filter((f) => f !== main && !f.isDetached())];
}

/** Types text into the focused element like a keyboard would (fires real input events). */
export async function insertText(page: Page, text: string): Promise<void> {
  await page.keyboard.insertText(text);
}

/** Attaches `filePath` to the file input matching `selector`, searched in the page and in all its iframes. Throws if none. */
export async function uploadFile(page: Page, selector: string, filePath: string): Promise<void> {
  for (const frame of pageFrames(page)) {
    const el = await frame.$(selector).catch(() => null);
    if (!el) continue;
    await el.setInputFiles(filePath);
    return;
  }
  throw new Error('File upload field not found on the page');
}
