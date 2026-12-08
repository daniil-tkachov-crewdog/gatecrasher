// "Generate PDF customised CV", rendering part: the AI's CV → A4 HTML page in the chosen style (styles/cv-html.ts)
// → PDF printed by headless Chromium (replaces Electron printToPDF). Text stays selectable for ATS.
import { getBrowser } from '../../shared/browser';
import type { CvStyle } from '../../shared/contracts';
import { cvToHtml } from '../styles/cv-html';
import type { CvContent } from '../types';

export { cvToHtml };

const PRINT_TIMEOUT_MS = 30_000;

/** Renders the CV as an A4 PDF and returns its bytes. JavaScript is off in the rendering page. */
export async function renderCvPdf(cv: CvContent, style: CvStyle = 'classic'): Promise<Uint8Array> {
  const browser = await getBrowser();
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await ctx.newPage();
    const work = (async () => {
      await page.setContent(cvToHtml(cv, style), { waitUntil: 'load' });
      return page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    })();
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('PDF rendering timed out')), PRINT_TIMEOUT_MS));
    return new Uint8Array(await Promise.race([work, timeout]));
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
