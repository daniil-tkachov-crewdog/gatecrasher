// CV → self-contained A4 HTML page, in one of the CV styles. Pure (no Node or browser APIs): the server prints it to
// PDF and the web app shows the same HTML as the style previews. Text stays selectable for ATS.
import type { CvStyle } from '../../shared/contracts';
import type { CvContent } from '../types';

const esc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const joinEsc = (parts: (string | undefined)[], sep: string): string =>
  parts
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .map(esc)
    .join(sep);

/** The CV's content, escaped and split into the pieces every style lays out. */
interface Parts {
  name: string;
  headline: string;
  /** Contact items (already HTML): phone, email, LinkedIn link, location, nationality. */
  contacts: string[];
  summary: string;
  skills: { category: string; items: string[] }[];
  experience: { title: string; company: string; location: string; bullets: string[] }[];
  education: { degree: string; school: string; location: string; dates: string }[];
  certs: string[];
  languages: { language: string; level: string }[];
}

function toParts(cv: CvContent): Parts {
  const p = cv.personal;
  const linkedin = (p.linkedin ?? '').trim();
  const linkedinHref = /^https?:\/\//i.test(linkedin) ? linkedin : `https://${linkedin}`;
  const linkedinText = linkedin.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  const contacts = [
    ...[p.phone, p.email].map((x) => (x ?? '').trim()).filter(Boolean).map(esc),
    ...(linkedin ? [`<a href="${esc(linkedinHref)}">${esc(linkedinText)}</a>`] : []),
    ...[p.location, p.nationality].map((x) => (x ?? '').trim()).filter(Boolean).map(esc),
  ];
  return {
    name: esc(p.name),
    headline: esc(cv.title.trim()),
    contacts,
    summary: esc(cv.summary.trim()),
    skills: cv.skills
      .map((s) => ({ category: esc(s.category), items: s.items.map((i) => i.trim()).filter(Boolean).map(esc) }))
      .filter((s) => s.items.length),
    experience: cv.experience.map((e) => ({
      title: esc(e.title),
      company: esc(e.company),
      location: esc(e.location),
      bullets: e.bullets.map((b) => b.trim()).filter(Boolean).map(esc),
    })),
    education: cv.education.map((e) => ({ degree: esc(e.degree), school: esc(e.school), location: esc(e.location), dates: joinEsc([e.start, e.end], ' – ') })),
    certs: cv.certifications.map((c) => c.trim()).filter(Boolean).map(esc),
    languages: cv.languages.filter((l) => l.language.trim()).map((l) => ({ language: esc(l.language), level: esc(l.level.trim()) })),
  };
}

// ---------- shared building blocks ----------

const sec = (title: string, body: string, cls = ''): string => (body ? `<section class="${cls}"><h2>${title}</h2>${body}</section>` : '');
const bullets = (b: string[]): string => (b.length ? `<ul>${b.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
const summaryHtml = (d: Parts): string => (d.summary ? `<p>${d.summary}</p>` : '');
const skillLines = (d: Parts): string => d.skills.map((s) => `<p class="skill"><b>${s.category}:</b> ${s.items.join(', ')}</p>`).join('');
const certList = (d: Parts): string => bullets(d.certs);
const langLine = (d: Parts, sep = ' · '): string =>
  d.languages.length ? `<p>${d.languages.map((l) => `${l.language}${l.level ? ` (${l.level})` : ''}`).join(sep)}</p>` : '';
const langList = (d: Parts): string =>
  d.languages.length ? `<ul class="plain">${d.languages.map((l) => `<li><b>${l.language}</b>${l.level ? ` — ${l.level}` : ''}</li>`).join('')}</ul>` : '';
const contactLine = (d: Parts, sep = ' · '): string => (d.contacts.length ? `<div class="contact">${d.contacts.join(sep)}</div>` : '');
const headlineHtml = (d: Parts): string => (d.headline ? `<div class="headline">${d.headline}</div>` : '');

/** Experience items in the most common shape: title / company + location / bullets. */
const expItems = (d: Parts): string =>
  d.experience
    .map(
      (e) => `<div class="item">
        <div class="row"><span class="what">${e.title}</span></div>
        <div class="row sub"><span>${e.company}</span><span>${e.location}</span></div>
        ${bullets(e.bullets)}
      </div>`,
    )
    .join('');

const eduItems = (d: Parts): string =>
  d.education
    .map(
      (e) => `<div class="item">
        <div class="row"><span class="what">${e.degree}</span><span>${e.dates}</span></div>
        <div class="row sub"><span>${e.school}</span><span>${e.location}</span></div>
      </div>`,
    )
    .join('');

/** Base CSS: A4 page box in print, the same page drawn on screen for the previews. */
const base = (margin: string, extra = ''): string => `
  @page { size: A4; margin: ${margin}; }
  ${extra}
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; }
  @media screen { html { background: #fff; } body { width: 210mm; min-height: 297mm; padding: ${margin}; } }
  a { color: inherit; text-decoration: none; }
  p { margin: 0 0 3pt; }
  ul { margin: 2pt 0 0; padding-left: 14pt; }
  ul.plain { list-style: none; padding: 0; }
  li { margin-bottom: 1.5pt; }
  .item { margin-bottom: 6pt; break-inside: avoid; }
  .row { display: flex; justify-content: space-between; gap: 12pt; }
  .what { font-weight: 700; }
  h2 { break-after: avoid; }
`;

/**
 * Full-bleed pages (no @page margin, so backgrounds reach the sheet's edges): the body's padding is repeated on every
 * printed page, and an element with class "bleed" is drawn on every page (fixed in print, absolute on screen).
 */
const bleed = (padding: string): string => `${base('0')}
  body { padding: ${padding}; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  @media screen { body { padding: ${padding}; position: relative; } .bleed { position: absolute; } }
  @media print { .bleed { position: fixed; } }
  .bleed { top: 0; bottom: 0; left: 0; z-index: -1; }
`;

interface Rendered {
  css: string;
  body: string;
}

// ---------- the 10 styles ----------

const STYLES: Record<CvStyle, (d: Parts) => Rendered> = {
  classic: (d) => ({
    css: `${base('14mm 15mm')}
      body { font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; line-height: 1.35; color: #1a1a1a; }
      header { text-align: center; margin-bottom: 8pt; }
      h1 { margin: 0; font-size: 20pt; letter-spacing: .5pt; }
      .headline { margin-top: 2pt; font-size: 12pt; color: #2b4a7a; font-weight: 600; }
      .contact { margin-top: 3pt; font-size: 9.5pt; color: #444; }
      section { margin-top: 8pt; }
      h2 { margin: 0 0 4pt; padding-bottom: 2pt; font-size: 11pt; text-transform: uppercase; letter-spacing: .8pt; color: #2b4a7a; border-bottom: 1px solid #2b4a7a; }
      .sub { font-style: italic; color: #444; }`,
    body: `<header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d)}</header>
      ${sec('Profile', summaryHtml(d))}${sec('Skills', skillLines(d))}${sec('Experience', expItems(d))}
      ${sec('Education', eduItems(d))}${sec('Certifications', certList(d))}${sec('Languages', langLine(d))}`,
  }),

  // Dark column on the left of every page: the root background fills the whole sheet, margins included.
  sidebar: (d) => ({
    css: `${bleed('12mm 0')}
      .bleed { width: 66mm; background: #1f2a37; }
      body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 10pt; line-height: 1.4; color: #222; }
      .wrap { display: grid; grid-template-columns: 66mm 1fr; }
      aside { padding: 0 7mm 0 9mm; color: #e5e9ef; }
      main { padding: 0 12mm 0 9mm; }
      h1 { margin: 0; font-size: 19pt; line-height: 1.15; color: #fff; }
      .headline { margin-top: 4pt; font-size: 10.5pt; color: #8fd3c7; font-weight: 600; }
      aside h2 { margin: 14pt 0 5pt; font-size: 9pt; text-transform: uppercase; letter-spacing: 1.4pt; color: #8fd3c7; }
      aside .contact-list p { margin-bottom: 4pt; word-break: break-word; }
      aside .skill-group { margin-bottom: 6pt; }
      aside .skill-group b { display: block; color: #fff; font-size: 9pt; margin-bottom: 1pt; }
      aside ul { padding-left: 11pt; }
      main section { margin-bottom: 10pt; }
      main h2 { margin: 0 0 6pt; font-size: 12pt; color: #1f2a37; text-transform: uppercase; letter-spacing: 1pt; }
      main h2::after { content: ''; display: block; width: 28pt; height: 2.5pt; margin-top: 3pt; background: #2bb3a0; }
      .sub { color: #2b8f81; font-weight: 600; }`,
    body: `<div class="bleed"></div><div class="wrap">
      <aside>
        <h1>${d.name}</h1>${headlineHtml(d)}
        ${d.contacts.length ? `<h2>Contact</h2><div class="contact-list">${d.contacts.map((c) => `<p>${c}</p>`).join('')}</div>` : ''}
        ${d.skills.length ? `<h2>Skills</h2>${d.skills.map((s) => `<div class="skill-group"><b>${s.category}</b>${s.items.join(', ')}</div>`).join('')}` : ''}
        ${d.languages.length ? `<h2>Languages</h2>${langList(d)}` : ''}
        ${d.certs.length ? `<h2>Certifications</h2>${certList(d)}` : ''}
      </aside>
      <main>${sec('Profile', summaryHtml(d))}${sec('Experience', expItems(d))}${sec('Education', eduItems(d))}</main>
    </div>`,
  }),

  minimal: (d) => ({
    css: `${base('20mm 22mm')}
      body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 9.8pt; line-height: 1.55; color: #333; font-weight: 300; }
      h1 { margin: 0; font-size: 28pt; font-weight: 200; letter-spacing: -.5pt; color: #111; }
      .headline { margin-top: 2pt; font-size: 11pt; color: #777; }
      .contact { margin-top: 8pt; font-size: 8.8pt; color: #888; }
      header { margin-bottom: 18pt; }
      section { margin-top: 16pt; }
      h2 { margin: 0 0 7pt; font-size: 7.5pt; font-weight: 600; text-transform: uppercase; letter-spacing: 2.5pt; color: #999; }
      .what { font-weight: 500; color: #111; }
      .sub { color: #888; }
      ul { list-style: none; padding: 0; }
      li::before { content: '–  '; color: #bbb; }
      .skill b { font-weight: 500; color: #111; }`,
    body: `<header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d, '&nbsp;&nbsp;/&nbsp;&nbsp;')}</header>
      ${sec('About', summaryHtml(d))}${sec('Experience', expItems(d))}${sec('Skills', skillLines(d))}
      ${sec('Education', eduItems(d))}${sec('Certifications', certList(d))}${sec('Languages', langLine(d, '&nbsp;&nbsp;/&nbsp;&nbsp;'))}`,
  }),

  executive: (d) => ({
    css: `${base('16mm 17mm')}
      body { font-family: Georgia, 'Times New Roman', Times, serif; font-size: 10.5pt; line-height: 1.4; color: #222; }
      header { border-bottom: 3pt double #7a1f2b; padding-bottom: 8pt; margin-bottom: 6pt; }
      h1 { margin: 0; font-size: 25pt; font-weight: 400; color: #7a1f2b; letter-spacing: .3pt; }
      .headline { margin-top: 2pt; font-size: 12pt; font-style: italic; color: #444; }
      .contact { margin-top: 5pt; font-size: 9.3pt; color: #555; }
      section { margin-top: 10pt; }
      h2 { margin: 0 0 5pt; padding: 2.5pt 7pt; font-size: 10.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2pt;
        color: #7a1f2b; background: #f4ecec; border-left: 4pt solid #7a1f2b; }
      .sub { font-style: italic; color: #555; }
      li::marker { color: #7a1f2b; }`,
    body: `<header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d, ' &nbsp;|&nbsp; ')}</header>
      ${sec('Executive Summary', summaryHtml(d))}${sec('Professional Experience', expItems(d))}${sec('Core Competencies', skillLines(d))}
      ${sec('Education', eduItems(d))}${sec('Certifications', certList(d))}${sec('Languages', langLine(d))}`,
  }),

  // Coloured band across the top of the first page only.
  banner: (d) => ({
    css: `${base('14mm 15mm', '@page :first { margin-top: 0; }')}
      @media screen { body { padding-top: 0; } }
      body { font-family: 'Trebuchet MS', 'Segoe UI', Arial, sans-serif; font-size: 10.2pt; line-height: 1.4; color: #1d2b2b; }
      header { margin: 0 -15mm 12pt; padding: 13mm 15mm 10mm; background: #0f6e6e; color: #fff; }
      h1 { margin: 0; font-size: 26pt; letter-spacing: .5pt; }
      .headline { margin-top: 2pt; font-size: 12.5pt; color: #bfe9e4; }
      .contact { margin-top: 7pt; font-size: 9.2pt; color: #e6f6f4; }
      section { margin-top: 9pt; }
      h2 { margin: 0 0 5pt; font-size: 12pt; color: #0f6e6e; }
      h2::before { content: ''; display: inline-block; width: 8pt; height: 8pt; margin-right: 6pt; background: #f2a541; border-radius: 2pt; }
      .sub { color: #0f6e6e; }
      .skills-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2pt 14pt; }`,
    body: `<header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d, ' &nbsp;•&nbsp; ')}</header>
      ${sec('Profile', summaryHtml(d))}${sec('Experience', expItems(d))}
      ${sec('Skills', d.skills.length ? `<div class="skills-grid">${skillLines(d)}</div>` : '')}
      ${sec('Education', eduItems(d))}${sec('Certifications', certList(d))}${sec('Languages', langLine(d))}`,
  }),

  timeline: (d) => ({
    css: `${base('15mm 16mm')}
      body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 10pt; line-height: 1.4; color: #262640; }
      header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16pt; padding-bottom: 8pt; border-bottom: 1.5pt solid #4b47b8; }
      h1 { margin: 0; font-size: 23pt; color: #4b47b8; }
      .headline { font-size: 11pt; color: #555; }
      .contact { text-align: right; font-size: 8.8pt; color: #555; line-height: 1.6; }
      section { margin-top: 11pt; }
      h2 { margin: 0 0 6pt; font-size: 11pt; text-transform: uppercase; letter-spacing: 1.5pt; color: #4b47b8; }
      .tl { border-left: 1.5pt solid #c9c7ef; margin-left: 4pt; padding-left: 14pt; }
      .tl .item { position: relative; }
      .tl .item::before { content: ''; position: absolute; left: -19.5pt; top: 3pt; width: 8pt; height: 8pt; border-radius: 50%; background: #fff; border: 2pt solid #4b47b8; }
      .sub { color: #6b68c9; font-weight: 600; }
      .chips span { display: inline-block; margin: 0 4pt 4pt 0; padding: 1pt 6pt; border-radius: 8pt; background: #eeedfb; color: #35338a; font-size: 9pt; }`,
    body: `<header><div><h1>${d.name}</h1>${headlineHtml(d)}</div>${d.contacts.length ? `<div class="contact">${d.contacts.join('<br>')}</div>` : ''}</header>
      ${sec('Profile', summaryHtml(d))}
      ${sec('Career', d.experience.length ? `<div class="tl">${expItems(d)}</div>` : '')}
      ${sec('Education', d.education.length ? `<div class="tl">${eduItems(d)}</div>` : '')}
      ${sec('Skills', d.skills.map((s) => `<p><b>${s.category}</b></p><div class="chips">${s.items.map((i) => `<span>${i}</span>`).join('')}</div>`).join(''))}
      ${sec('Certifications', certList(d))}${sec('Languages', langLine(d))}`,
  }),

  // Section labels in a narrow left column, content on the right.
  grid: (d) => ({
    css: `${base('16mm 16mm')}
      body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 9.8pt; line-height: 1.42; color: #111; }
      header { margin-bottom: 12pt; }
      h1 { margin: 0; font-size: 34pt; line-height: 1; font-weight: 800; letter-spacing: -1pt; }
      .headline { margin-top: 5pt; font-size: 12pt; font-weight: 700; color: #e03a2f; }
      .contact { margin-top: 6pt; font-size: 9pt; }
      section { display: grid; grid-template-columns: 36mm 1fr; gap: 0 6mm; padding: 8pt 0; border-top: 2pt solid #111; }
      h2 { margin: 0; font-size: 9.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: .5pt; color: #e03a2f; }
      .sub { color: #555; }
      ul { list-style: square; }
      li::marker { color: #e03a2f; }`,
    body: `<header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d, ' — ')}</header>
      ${sec('Profile', summaryHtml(d))}${sec('Experience', d.experience.length ? `<div>${expItems(d)}</div>` : '')}
      ${sec('Skills', d.skills.length ? `<div>${skillLines(d)}</div>` : '')}${sec('Education', d.education.length ? `<div>${eduItems(d)}</div>` : '')}
      ${sec('Certifications', certList(d))}${sec('Languages', langLine(d))}`,
  }),

  // Plain, dense and single column: easy for applicant tracking systems to parse.
  compact: (d) => ({
    css: `${base('11mm 13mm')}
      body { font-family: Arial, Helvetica, sans-serif; font-size: 9.6pt; line-height: 1.28; color: #000; }
      h1 { margin: 0; font-size: 16pt; }
      .headline { font-size: 10.5pt; font-weight: 700; }
      .contact { font-size: 9pt; }
      section { margin-top: 6pt; }
      h2 { margin: 0 0 2pt; font-size: 10pt; font-weight: 700; text-transform: uppercase; }
      .item { margin-bottom: 4pt; }
      .sub { font-style: italic; }
      li { margin-bottom: 0; }`,
    body: `<header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d, ' | ')}</header>
      ${sec('Summary', summaryHtml(d))}${sec('Skills', skillLines(d))}${sec('Work Experience', expItems(d))}
      ${sec('Education', eduItems(d))}${sec('Certifications', certList(d))}${sec('Languages', langLine(d, ', '))}`,
  }),

  // Coral stripe down the left edge of every page, numbered sections, skill pills.
  creative: (d) => {
    let n = 0;
    const num = (title: string, body: string) => (body ? sec(`<span class="n">0${++n}</span>${title}`, body) : '');
    return {
      css: `${bleed('15mm 15mm 15mm 20mm')}
        .bleed { width: 6mm; background: #ff6b5b; }
        body { font-family: 'Avenir Next', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #2d2a32; }
        h1 { margin: 0; font-size: 30pt; font-weight: 800; letter-spacing: -.5pt; color: #2d2a32; }
        h1::after { content: ''; display: block; width: 46pt; height: 5pt; margin-top: 4pt; background: #ff6b5b; }
        .headline { margin-top: 6pt; font-size: 12pt; font-weight: 600; color: #ff6b5b; }
        .contact { margin-top: 5pt; font-size: 9pt; color: #6b6672; }
        header { margin-bottom: 8pt; }
        section { margin-top: 11pt; }
        h2 { margin: 0 0 5pt; font-size: 13pt; font-weight: 800; color: #2d2a32; }
        h2 .n { margin-right: 6pt; color: #ff6b5b; font-size: 10pt; }
        .sub { color: #8a5cf6; font-weight: 600; }
        li::marker { color: #ff6b5b; }
        .cat { margin: 3pt 0 2pt; font-weight: 700; font-size: 9pt; text-transform: uppercase; letter-spacing: .6pt; color: #6b6672; }
        .pills span { display: inline-block; margin: 0 4pt 4pt 0; padding: 1.5pt 7pt; border-radius: 10pt; border: 1pt solid #ff6b5b; color: #c9463a; font-size: 9pt; }`,
      body: `<div class="bleed"></div><header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d, ' &nbsp;✦&nbsp; ')}</header>
        ${num('About me', summaryHtml(d))}${num('Experience', expItems(d))}
        ${num('Skills', d.skills.map((s) => `<div class="cat">${s.category}</div><div class="pills">${s.items.map((i) => `<span>${i}</span>`).join('')}</div>`).join(''))}
        ${num('Education', eduItems(d))}${num('Certifications', certList(d))}${num('Languages', langLine(d))}`,
    };
  },

  elegant: (d) => ({
    css: `${base('18mm 20mm')}
      body { font-family: Garamond, 'EB Garamond', 'Palatino Linotype', Palatino, Georgia, serif; font-size: 10.8pt; line-height: 1.45; color: #2b2b2b; }
      header { text-align: center; margin-bottom: 10pt; }
      h1 { margin: 0; font-size: 24pt; font-weight: 400; text-transform: uppercase; letter-spacing: 6pt; }
      .headline { margin-top: 3pt; font-size: 11.5pt; font-style: italic; color: #a0843c; letter-spacing: .5pt; }
      .contact { margin-top: 8pt; padding: 4pt 0; font-size: 9.3pt; color: #555; border-top: .6pt solid #a0843c; border-bottom: .6pt solid #a0843c; }
      section { margin-top: 11pt; }
      h2 { display: flex; align-items: center; gap: 9pt; margin: 0 0 6pt; font-size: 10.5pt; font-weight: 400; text-transform: uppercase; letter-spacing: 3pt; color: #a0843c; }
      h2::before, h2::after { content: ''; flex: 1; height: .6pt; background: #d6c79f; }
      .summary { text-align: center; font-style: italic; }
      .what { font-weight: 600; }
      .sub { font-style: italic; color: #666; }
      ul { list-style: none; padding-left: 10pt; }
      li::before { content: '◆'; margin: 0 6pt 0 -10pt; font-size: 6pt; vertical-align: 2pt; color: #a0843c; }`,
    body: `<header><h1>${d.name}</h1>${headlineHtml(d)}${contactLine(d, ' &nbsp;·&nbsp; ')}</header>
      ${sec('Profile', d.summary ? `<p class="summary">${d.summary}</p>` : '')}${sec('Experience', expItems(d))}${sec('Expertise', skillLines(d))}
      ${sec('Education', eduItems(d))}${sec('Certifications', certList(d))}${sec('Languages', langLine(d))}`,
  }),
};

/** The CV as a self-contained A4 HTML document in the given style (Classic if unknown). */
export function cvToHtml(cv: CvContent, style: CvStyle = 'classic'): string {
  const { css, body } = (STYLES[style] ?? STYLES.classic)(toParts(cv));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(cv.personal.name)}</title><style>${css}</style></head><body>${body}</body></html>`;
}

/** Made-up CV used for the style previews. */
export const SAMPLE_CV: CvContent = {
  personal: { name: 'Alex Morgan', phone: '+44 7700 900123', email: 'alex.morgan@example.com', location: 'London, UK', nationality: 'British', linkedin: 'linkedin.com/in/alex-morgan' },
  title: 'Senior Product Manager',
  summary:
    'Product manager with 8 years of experience shipping B2B SaaS products. Turns customer research into clear roadmaps, leads cross-functional teams and grew annual recurring revenue by 40% at the last company.',
  skills: [
    { category: 'Product', items: ['Roadmapping', 'Discovery', 'A/B testing', 'Pricing'] },
    { category: 'Tools', items: ['Jira', 'Figma', 'Amplitude', 'SQL'] },
    { category: 'Leadership', items: ['Stakeholder management', 'Mentoring', 'OKRs'] },
  ],
  experience: [
    {
      title: 'Senior Product Manager',
      company: 'Brightlane Software',
      location: 'London',
      bullets: ['Led a team of 9 to relaunch the analytics product, lifting weekly active users by 35%.', 'Introduced quarterly discovery sprints that cut feature rework by half.', 'Owned pricing changes that added £1.2M in annual revenue.'],
    },
    {
      title: 'Product Manager',
      company: 'Northwind Logistics',
      location: 'Manchester',
      bullets: ['Built the self-service onboarding flow, reducing time to first value from 14 to 3 days.', 'Ran 40+ customer interviews a quarter to shape the roadmap.'],
    },
    {
      title: 'Business Analyst',
      company: 'Calder & Co',
      location: 'Leeds',
      bullets: ['Automated weekly reporting, saving the operations team 10 hours a week.'],
    },
  ],
  education: [{ degree: 'BSc Business Management', school: 'University of Leeds', location: 'Leeds', start: '2012', end: '2015' }],
  certifications: ['Certified Scrum Product Owner (CSPO)', 'Google Analytics Certification'],
  languages: [
    { language: 'English', level: 'Native' },
    { language: 'Spanish', level: 'Professional' },
  ],
};
