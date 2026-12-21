// Decides, for every field of a page, who fills it: the script (saved answers), the CV upload, the AI or the user.
// Sensitive questions (diversity, salary, visa, legal…) with no saved answer always go to the user, never to the AI.
import type { ExtensionSettings } from '../../shared/contracts';
import type { FillDecision, FormFieldInfo, Profile } from '../types';
import { matchKey } from './match-key';
import { pickOption } from './pick-option';
import { hasPhrase, normalize, wordOverlap } from './text';

const CV_WORDS = ['cv', 'resume', 'résumé', 'curriculum vitae'];
/** A file input about one of these is not the CV. */
const OTHER_FILE_WORDS = ['cover letter', 'covering letter', 'portfolio', 'transcript', 'certificate', 'photo', 'picture', 'passport', 'other', 'additional', 'supporting'];
/** "If yes, please provide details": a follow-up of the question just before it. */
const FOLLOW_UP = /^(if (yes|so|applicable|you answered yes)|please (give|provide) (details|more)|details\b|provide details)/i;
const NO = /^(no|n|none|false|i do not|i don t|i am not)\b/i;
const YES = /^(yes|y|true|i am|i do|i will)\b/i;
/** A lone "I have finished answering this section" box: always ticked. */
const SECTION_DONE = /\b(finished|completed|done) (answering|with) (this|the) (section|page|questions?)\b/i;
const PREFER_NOT = /^(i )?(prefer not|rather not|do not wish|don t wish|decline)/i;

/** The age band holding the age ("22" → "18-24", "65+" / "65 and over", "Under 18"). */
function ageOption(options: string[], age: string): string | null {
  const n = Number(age.match(/\d+/)?.[0]);
  if (!Number.isFinite(n)) return null;
  for (const o of options) {
    const t = o.toLowerCase();
    const nums = [...t.matchAll(/\d+/g)].map((m) => Number(m[0]));
    if (nums.length >= 2 && n >= nums[0]! && n <= nums[1]!) return o;
    if (nums.length === 1) {
      if (/(under|below|less than|younger)/.test(t) && n < nums[0]!) return o;
      if (/(\+|over|above|older|and up|or more|plus)/.test(t) && n >= nums[0]!) return o;
    }
  }
  return null;
}
/** A saved custom question answers a field when this share of their words match. */
const CUSTOM_MATCH = 0.6;

/** A phone field asking for the country code ("Phone number with country code", placeholder "+44…"): +CC and no leading 0. */
function phoneFor(field: FormFieldInfo, phone: string, code: string | undefined): string {
  const p = phone.trim();
  if (p.startsWith('+') || p.startsWith('00')) return p;
  const wantsCode = /country code|international|\+\d/i.test(`${field.label} ${field.placeholder}`);
  if (!wantsCode) return p;
  const cc = (code ?? '').trim().replace(/^00/, '+') || '+44';
  return `${cc.startsWith('+') ? cc : `+${cc}`} ${p.replace(/^0/, '')}`;
}

export function isSensitive(label: string, words: string[]): boolean {
  const l = normalize(label);
  return words.some((w) => hasPhrase(l, w));
}

type Settings = Pick<ExtensionSettings, 'synonyms' | 'sensitiveWords'>;

function decide(field: FormFieldInfo, profile: Profile, settings: Settings, cvInput: string | null): FillDecision {
  const { id, kind } = field;
  const label = field.label || field.placeholder;

  if (kind === 'file') {
    if (id === cvInput) return field.value ? { id, by: 'skip' } : { id, by: 'cv' };
    return { id, by: 'user', reason: 'file upload' };
  }
  // Already filled by the site (or by an earlier run): leave it.
  if (field.value.trim() && kind !== 'checkbox') return { id, by: 'skip' };

  const choice = kind === 'select' || kind === 'radio' || kind === 'combobox' || (kind === 'checkbox' && field.options.length > 1);
  const key = matchKey(field, settings.synonyms);
  const saved = key ? profile.values[key] : undefined;

  if (kind === 'checkbox' && field.options.length <= 1 && SECTION_DONE.test(label)) return { id, by: 'script', key: 'custom', value: 'true' };

  if (key && saved) {
    // "Do you identify as transgender?" is the opposite of "Is your gender the same as assigned at birth?".
    if (key === 'genderSameAsBirth' && /\btrans(gender)?\b/i.test(label) && (YES.test(saved) || NO.test(saved))) {
      const flipped = YES.test(saved) ? 'No' : 'Yes';
      if (!choice) return { id, by: 'script', key, value: flipped };
      const option = pickOption(field.options, flipped);
      if (option) return { id, by: 'script', key, value: option };
    }
    if (key === 'age' && choice) {
      const option = ageOption(field.options, saved);
      if (option) return { id, by: 'script', key, value: option };
    }
    if (kind === 'checkbox' && field.options.length <= 1) return { id, by: 'script', key, value: YES.test(saved) ? 'true' : 'false' };
    // A yes / no answer never goes into a text box: an open question ("Why is this the right step…") is the AI's.
    const yesNo = YES.test(saved.trim()) || NO.test(saved.trim());
    if (!choice && !(yesNo && kind === 'textarea')) return { id, by: 'script', key, value: key === 'phone' ? phoneFor(field, saved, profile.values.phoneCountryCode) : saved };
    const option = pickOption(field.options, saved);
    if (option) return { id, by: 'script', key, value: option };
    // A combobox may load its options only after typing: type the saved value.
    if (kind === 'combobox' && !field.options.length) return { id, by: 'script', key, value: saved };
  }

  if (!key || !saved) {
    const custom = profile.custom
      .map((c) => ({ c, score: wordOverlap(c.question, label) }))
      .sort((a, b) => b.score - a.score)[0];
    if (custom && custom.score >= CUSTOM_MATCH) {
      if (!choice) return { id, by: 'script', key: 'custom', value: custom.c.answer };
      const option = pickOption(field.options, custom.c.answer);
      if (option) return { id, by: 'script', key: 'custom', value: option };
    }
  }

  // "How did you hear about us?" with no saved answer: a random option.
  if (key === 'hearAboutUs' && !saved && choice && field.options.length) {
    const opts = field.options.filter((o) => !/^(other|none|select|choose|please)/i.test(o.trim()));
    const list = opts.length ? opts : field.options;
    return { id, by: 'script', key, value: list[Math.floor(Math.random() * list.length)]! };
  }
  if (isSensitive(label, settings.sensitiveWords)) {
    // A diversity question with no saved answer: "Prefer not to say" when offered.
    const preferNot = choice ? field.options.find((o) => PREFER_NOT.test(normalize(o))) : undefined;
    if (preferNot) return { id, by: 'script', key: 'custom', value: preferNot };
    return { id, by: 'user', reason: 'personal question, no saved answer' };
  }
  // A lone checkbox nobody matched (terms, consent, "keep me updated"): the user's call.
  if (kind === 'checkbox' && field.options.length <= 1) return { id, by: 'user', reason: 'tick it yourself if it applies' };
  if (!label.trim() && !field.hint.trim()) return { id, by: 'skip' };
  return key ? { id, by: 'ai', key } : { id, by: 'ai' };
}

/** The file input the CV goes into: one that names the CV, else the first one that is not about another document ("Attach"). */
function cvInputOf(fields: FormFieldInfo[]): string | null {
  const files = fields.filter((f) => f.kind === 'file').map((f) => ({ f, text: normalize(`${f.label || f.placeholder} ${f.hint}`) }));
  const named = files.find((x) => CV_WORDS.some((w) => hasPhrase(x.text, w)));
  if (named) return named.f.id;
  return files.find((x) => !OTHER_FILE_WORDS.some((w) => hasPhrase(x.text, w)))?.f.id ?? null;
}

export function planFill(fields: FormFieldInfo[], profile: Profile, settings: Settings): FillDecision[] {
  const cvInput = cvInputOf(fields);
  const out: FillDecision[] = [];
  for (const [i, f] of fields.entries()) {
    const prev = i > 0 ? out[i - 1] : undefined;
    const prevField = fields[i - 1];
    // "If yes, please provide details" after a question answered No: N/A.
    if (prevField && FOLLOW_UP.test(fieldTitle(f)) && !f.value.trim() && (f.kind === 'text' || f.kind === 'textarea')) {
      const prevValue = prev?.by === 'script' ? prev.value : prevField.value;
      if (prevValue && NO.test(prevValue.trim())) {
        out.push({ id: f.id, by: 'script', key: 'custom', value: 'N/A' });
        continue;
      }
    }
    out.push(decide(f, profile, settings, cvInput));
  }
  return out;
}

/** The question for the AI: a follow-up ("If yes, please provide details") carries the question before it. */
export function aiQuestion(fields: FormFieldInfo[], i: number): string {
  const f = fields[i]!;
  const title = fieldTitle(f);
  const prev = fields[i - 1];
  return prev && FOLLOW_UP.test(title) ? `${fieldTitle(prev)} → ${title}` : title;
}

/** Normalised label of a field, used to tell the user which fields need them. */
export const fieldTitle = (f: Pick<FormFieldInfo, 'label' | 'placeholder' | 'hint'>): string =>
  cleanLabel(f.label || f.placeholder || f.hint).slice(0, 120);

/** A label without HTML, asterisks and "Required" / "Optional" markers ("First name* Required" → "First name"). */
export function cleanLabel(label: string): string {
  return label
    .replace(/<[^>]*>/g, ' ')
    .replace(/\(?\b(required|optional|mandatory)\b\)?\.?/gi, ' ')
    .replace(/\*/g, ' ')
    .replace(/\b(please )?(select|choose) (one|an option)\b\.?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
