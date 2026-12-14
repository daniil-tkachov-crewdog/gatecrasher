// Text helpers of the matcher.

/** Lowercase words only: "first_name" / "First Name*" → "first name". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when `phrase` (normalized) is in `text` (normalized) as whole words; a plural "s" / "es" is allowed. */
export function hasPhrase(text: string, phrase: string): boolean {
  const p = normalize(phrase);
  if (!p || !text) return false;
  return new RegExp(`(^| )${escape(p)}(s|es)?( |$)`).test(text);
}

/** Share of the question's words found in the other text (0–1), ignoring short filler words. */
export function wordOverlap(question: string, other: string): number {
  const words = (s: string) => new Set(normalize(s).split(' ').filter((w) => w.length > 2));
  const q = words(question);
  if (!q.size) return 0;
  const o = words(other);
  let hit = 0;
  for (const w of q) if (o.has(w)) hit++;
  return hit / Math.max(q.size, o.size);
}

/** Words of name / id attributes: "candidateFirstName" / "first_name" → "candidate first name". */
export const normalizeHint = (s: string): string => normalize(s.replace(/([a-z])([A-Z])/g, '$1 $2'));
