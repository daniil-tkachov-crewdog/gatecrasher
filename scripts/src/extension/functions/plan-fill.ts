// Decides, for every field of a page, who fills it: the script (saved answers), the CV upload, the AI or the user.
// Sensitive questions (diversity, salary, visa, legal…) with no saved answer always go to the user, never to the AI.
import type { ExtensionSettings } from '../../shared/contracts';
import type { FillDecision, FormFieldInfo, Profile } from '../types';
import { matchKey } from './match-key';
import { pickOption } from './pick-option';
import { hasPhrase, normalize, wordOverlap } from './text';

const CV_WORDS = ['cv', 'resume', 'résumé', 'curriculum vitae'];
const YES = /^(yes|y|true|i am|i do|i will)\b/i;
/** A saved custom question answers a field when this share of their words match. */
const CUSTOM_MATCH = 0.6;

export function isSensitive(label: string, words: string[]): boolean {
  const l = normalize(label);
  return words.some((w) => hasPhrase(l, w));
}

type Settings = Pick<ExtensionSettings, 'synonyms' | 'sensitiveWords'>;

function decide(field: FormFieldInfo, profile: Profile, settings: Settings): FillDecision {
  const { id, kind } = field;
  const label = field.label || field.placeholder;

  if (kind === 'file') {
    const text = normalize(`${label} ${field.hint}`);
    if (CV_WORDS.some((w) => hasPhrase(text, w))) return field.value ? { id, by: 'skip' } : { id, by: 'cv' };
    return { id, by: 'user', reason: 'File upload' };
  }
  // Already filled by the site (or by an earlier run): leave it.
  if (field.value.trim() && kind !== 'checkbox') return { id, by: 'skip' };

  const choice = kind === 'select' || kind === 'radio' || kind === 'combobox' || (kind === 'checkbox' && field.options.length > 1);
  const key = matchKey(field, settings.synonyms);
  const saved = key ? profile.values[key] : undefined;

  if (key && saved) {
    if (kind === 'checkbox' && field.options.length <= 1) return { id, by: 'script', key, value: YES.test(saved) ? 'true' : 'false' };
    if (!choice) return { id, by: 'script', key, value: saved };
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

  if (isSensitive(label, settings.sensitiveWords)) return { id, by: 'user', reason: 'Personal question: answer it yourself' };
  // A lone checkbox nobody matched (terms, consent, "keep me updated"): the user's call.
  if (kind === 'checkbox' && field.options.length <= 1) return { id, by: 'user', reason: 'Tick it yourself if it applies' };
  if (!label.trim() && !field.hint.trim()) return { id, by: 'skip' };
  return key ? { id, by: 'ai', key } : { id, by: 'ai' };
}

export function planFill(fields: FormFieldInfo[], profile: Profile, settings: Settings): FillDecision[] {
  return fields.map((f) => decide(f, profile, settings));
}

/** Normalised label of a field, used to tell the user which fields need them. */
export const fieldTitle = (f: Pick<FormFieldInfo, 'label' | 'placeholder' | 'hint'>): string =>
  (f.label || f.placeholder || f.hint).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/\s*\*\s*$/, '').trim().slice(0, 120);
