// "Generate PDF customised CV", rendering part: the AI's CV → A4 HTML page → PDF printed by headless Chromium
// (replaces Electron printToPDF). Text stays selectable for ATS.
import { getBrowser } from '../../shared/browser';
import type { CvContent } from '../types';

const PRINT_TIMEOUT_MS = 30_000;

const esc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const join = (parts: string[], sep: string): string =>
  parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map(esc)
    .join(sep);

const section = (title: string, body: string): string => (body ? `<section><h2>${esc(title)}</h2>${body}</section>` : '');

/** The CV as a self-contained A4 HTML document. */
export function cvToHtml(cv: CvContent): string {
  const p = cv.personal;
  const linkedin = (p.linkedin ?? '').trim();
  const linkedinHref = /^https?:\/\//i.test(linkedin) ? linkedin : `https://${linkedin}`;
  const linkedinText = linkedin.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  const contact = [join([p.phone, p.email], ' · '), linkedin ? `<a href="${esc(linkedinHref)}">${esc(linkedinText)}</a>` : '', join([p.location, p.nationality], ' · ')]
    .filter(Boolean)
    .join(' · ');

  const skills = cv.skills
    .filter((s) => s.items.length)
    .map((s) => `<p class="skill"><b>${esc(s.category)}:</b> ${join(s.items, ', ')}</p>`)
    .join('');

  const experience = cv.experience
    .map(
      (e) => `<div class="item">
        <div class="row"><span class="what">${esc(e.title)}</span></div>
        <div class="row sub"><span>${esc(e.company)}</span><span>${esc(e.location)}</span></div>
        <ul>${e.bullets
          .filter((b) => b.trim())
          .map((b) => `<li>${esc(b)}</li>`)
          .join('')}</ul>
      </div>`,
    )
    .join('');

  const education = cv.education
    .map(
      (e) => `<div class="item">
        <div class="row"><span class="what">${esc(e.degree)}</span><span>${join([e.start, e.end], ' – ')}</span></div>
        <div class="row sub"><span>${esc(e.school)}</span><span>${esc(e.location)}</span></div>
      </div>`,
    )
    .join('');

  const certList = cv.certifications.filter((c) => c.trim());
  const certs = certList.length ? `<ul>${certList.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '';
  const languages = cv.languages.length
    ? `<p>${cv.languages.map((l) => `${esc(l.language)}${l.level.trim() ? ` (${esc(l.level)})` : ''}`).join(' · ')}</p>`
    : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(p.name)}</title><style>
    @page { size: A4; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; line-height: 1.35; color: #1a1a1a; }
    header { text-align: center; margin-bottom: 8pt; }
    h1 { margin: 0; font-size: 20pt; letter-spacing: 0.5pt; }
    .headline { margin-top: 2pt; font-size: 12pt; color: #2b4a7a; font-weight: 600; }
    .contact { margin-top: 3pt; font-size: 9.5pt; color: #444; }
    .contact a { color: inherit; text-decoration: none; }
    section { margin-top: 8pt; }
    h2 { margin: 0 0 4pt; padding-bottom: 2pt; font-size: 11pt; text-transform: uppercase; letter-spacing: 0.8pt; color: #2b4a7a; border-bottom: 1px solid #2b4a7a; }
    p { margin: 0 0 3pt; }
    .item { margin-bottom: 6pt; break-inside: avoid; }
    .row { display: flex; justify-content: space-between; gap: 12pt; }
    .what { font-weight: 700; }
    .sub { font-style: italic; color: #444; }
    ul { margin: 2pt 0 0; padding-left: 14pt; }
    li { margin-bottom: 1.5pt; }
  </style></head><body>
    <header>
      <h1>${esc(p.name)}</h1>
      ${cv.title.trim() ? `<div class="headline">${esc(cv.title)}</div>` : ''}
      ${contact ? `<div class="contact">${contact}</div>` : ''}
    </header>
    ${section('Profile', cv.summary.trim() ? `<p>${esc(cv.summary)}</p>` : '')}
    ${section('Skills', skills)}
    ${section('Experience', experience)}
    ${section('Education', education)}
    ${section('Certifications', certs)}
    ${section('Languages', languages)}
  </body></html>`;
}

/** Renders the CV as an A4 PDF and returns its bytes. JavaScript is off in the rendering page. */
export async function renderCvPdf(cv: CvContent): Promise<Uint8Array> {
  const browser = await getBrowser();
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await ctx.newPage();
    const work = (async () => {
      await page.setContent(cvToHtml(cv), { waitUntil: 'load' });
      return page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    })();
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('PDF rendering timed out')), PRINT_TIMEOUT_MS));
    return new Uint8Array(await Promise.race([work, timeout]));
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
