// Which profile key a form field asks for, by script only: the autocomplete attribute first, then the label words
// (the admin's synonym dictionary), then the name / id attributes. The longest matching phrase wins.
import type { ProfileKey } from '../../shared/contracts';
import type { FormFieldInfo } from '../types';
import { hasPhrase, normalize, normalizeHint } from './text';

/** HTML autocomplete tokens → profile key. */
const AUTOCOMPLETE: Record<string, ProfileKey> = {
  'given-name': 'firstName',
  'family-name': 'lastName',
  name: 'fullName',
  email: 'email',
  tel: 'phone',
  'tel-national': 'phone',
  'tel-country-code': 'phoneCountryCode',
  'street-address': 'address',
  'address-line1': 'address',
  'address-level2': 'city',
  'postal-code': 'postcode',
  country: 'country',
  'country-name': 'country',
  organization: 'currentCompany',
  'organization-title': 'currentTitle',
  url: 'website',
  sex: 'gender',
};

/** A label this long, or ending with "?", is a question: only phrases of 2+ words match it. */
const QUESTION_WORDS = 7;

function bestKey(text: string, synonyms: Record<ProfileKey, string[]>, question: boolean): { key: ProfileKey; len: number } | null {
  let best: { key: ProfileKey; len: number } | null = null;
  for (const [key, phrases] of Object.entries(synonyms) as [ProfileKey, string[]][]) {
    for (const phrase of phrases) {
      const p = normalize(phrase);
      if (question && !p.includes(' ')) continue;
      if (hasPhrase(text, p) && (!best || p.length > best.len)) best = { key, len: p.length };
    }
  }
  return best;
}

export function matchKey(field: Pick<FormFieldInfo, 'label' | 'hint' | 'placeholder' | 'autocomplete' | 'kind'>, synonyms: Record<ProfileKey, string[]>): ProfileKey | null {
  const ac = field.autocomplete.toLowerCase().split(/\s+/).find((t) => t in AUTOCOMPLETE);
  if (ac) return AUTOCOMPLETE[ac]!;
  if (field.kind === 'email') return 'email';
  if (field.kind === 'tel') return 'phone';

  const label = normalize(field.label || field.placeholder);
  const question = field.label.trim().endsWith('?') || label.split(' ').length >= QUESTION_WORDS;
  const byLabel = bestKey(label, synonyms, question);
  if (byLabel) return byLabel.key;
  // Name / id attributes ("candidate_first_name") only when the label says nothing useful.
  if (!question) return bestKey(normalizeHint(field.hint), synonyms, false)?.key ?? null;
  return null;
}
