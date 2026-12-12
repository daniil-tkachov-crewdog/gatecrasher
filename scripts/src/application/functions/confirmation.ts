// Application sent or not: decided ONLY by this script, never by the AI. After the app's own click, the page must
// show a confirmation that was not there before the click: a "thank you for applying / application received" text
// (any frame), or a move to a thank-you / confirmation / success URL. The AI's own words count for nothing.
import type { Page } from 'playwright-core';
import type { FormField } from './form-page';
import { readFullText } from './form-page';

/** Texts a website shows once it has received an application. */
const CONFIRMATION_TEXT: RegExp[] = [
  /thank(s| you)[^.!\n]{0,40}\b(for|on) (your )?(applying|application|submission|submitting)\b/i,
  /\b(your )?application (has been|was|is|been)? ?(successfully )?(submitted|received|sent|complete|completed)\b/i,
  /\bwe('ve| have) (successfully )?received your (application|cv|resume|submission)/i,
  /\b(application|submission) (successful|complete|confirmed|received)\b/i,
  /\bsuccessfully (applied|submitted)\b/i,
  /\byou('ve| have) (successfully )?applied\b/i,
  /\bthanks? for (applying|your application)\b/i,
  /\bwe('ve| have) got your (application|cv|resume|submission)\b/i,
  /\byou're all set\b[^\n]{0,60}\b(application|applied)\b/i,
];

/** URL paths a website moves to once it has received an application. */
const CONFIRMATION_URL = /(^|[/?#&])(thank[-_]?you|thanks|confirmation|confirmed|success|submitted|application[-_]?(complete|received|sent|submitted))([/?#&=.]|$)/i;

export interface Confirmation {
  confirmed: boolean;
  /** What on the page proves it (for the logs and the report). */
  evidence: string;
}

/** The confirmation texts in a page text. */
export function confirmationTexts(text: string): string[] {
  const out: string[] = [];
  // Curly apostrophes (we’ve, you’re) count as straight ones.
  const plain = text.replace(/[\u2018\u2019\u02BC]/g, "'");
  for (const re of CONFIRMATION_TEXT) {
    const m = plain.match(re);
    if (m) out.push(m[0].replace(/\s+/g, ' ').trim());
  }
  return out;
}

const pathOf = (url: string): string => {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return '';
  }
};

/**
 * Compares the page before the app's click with the page now. Confirmed only when a confirmation text appears that was
 * not on the page before, or the URL moves to a confirmation page it was not on before.
 */
export function judgeConfirmation(before: { url: string; text: string }, after: { url: string; text: string }): Confirmation {
  const had = new Set(confirmationTexts(before.text).map((t) => t.toLowerCase()));
  const fresh = confirmationTexts(after.text).filter((t) => !had.has(t.toLowerCase()));
  if (fresh.length) return { confirmed: true, evidence: `The page now says: "${fresh[0]}"` };
  const urlNow = CONFIRMATION_URL.test(pathOf(after.url));
  const urlBefore = CONFIRMATION_URL.test(pathOf(before.url));
  if (urlNow && !urlBefore && after.url !== before.url) return { confirmed: true, evidence: `Moved to a confirmation page: ${after.url}` };
  return { confirmed: false, evidence: '' };
}

/** The page as the confirmation check needs it. */
export async function snapshot(page: Page): Promise<{ url: string; text: string }> {
  return { url: page.url(), text: await readFullText(page).catch(() => '') };
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Polls the page for a confirmation (sites often show it a few seconds after the click). */
export async function waitForConfirmation(page: Page, before: { url: string; text: string }, ms: number, signal?: AbortSignal): Promise<Confirmation> {
  const until = Date.now() + ms;
  for (;;) {
    const c = judgeConfirmation(before, await snapshot(page));
    if (c.confirmed || Date.now() >= until || signal?.aborted) return c;
    await sleep(1_500);
  }
}

/**
 * What still blocks the form, found by the script from the fields: required fields left empty, unticked required
 * boxes, CV upload fields without a file, fields the site marks invalid. Given to the AI when a page does not move on.
 */
export function formBlockers(fields: FormField[]): string[] {
  const out: string[] = [];
  const groupsChecked = new Set<string>();
  for (const f of fields) {
    const group = /group (\S+)/.exec(f.details)?.[1];
    if (group && /\bchecked\b/.test(f.details) && !/\bunchecked\b/.test(f.details)) groupsChecked.add(group);
  }
  for (const f of fields) {
    if (f.kind === 'button' || f.kind === 'link') continue;
    const d = f.details;
    const name = `${f.id} "${f.label || f.kind}"`;
    if (/\bINVALID\b/.test(d)) out.push(`${name}: the site marks it invalid`);
    else if (!/\brequired\b/.test(d)) {
      if (f.kind === 'file' && /\bno file\b/.test(d) && /cv|resume|résumé|curriculum/i.test(f.label)) out.push(`${name}: CV upload field with no file`);
      continue;
    } else if (/\bempty\b/.test(d)) out.push(`${name}: required, still empty`);
    else if (/\bno file\b/.test(d)) out.push(`${name}: required file, none attached`);
    else if (/\bunchecked\b/.test(d)) {
      const group = /group (\S+)/.exec(d)?.[1];
      if (!group || !groupsChecked.has(group)) out.push(`${name}: required, not ticked / chosen`);
    } else if (f.kind === 'select' && /value "(|select.*|please select.*|choose.*|-+)"/i.test(d)) out.push(`${name}: required, no option chosen`);
  }
  return [...new Set(out)];
}
