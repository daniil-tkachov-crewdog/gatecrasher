// Is this page an application form? A score from page signals; the floating "Autofill" button shows at the admin's
// threshold (Admin → Extension, default 6).
import type { DetectSignals } from '../types';
import { hasPhrase, normalize } from './text';

export function detectScore(s: DetectSignals, applyWords: string[]): number {
  if (s.fieldCount < 2) return 0;
  let score = 0;
  if (s.hasFileInput) score += 3;
  if (s.hasEmail) score += 2;
  if (s.hasPhone) score += 2;
  if (s.hasName) score += 2;
  if (s.hasLocation) score += 1;
  if (s.buttons.some((b) => /\b(apply|submit( (my )?application)?|send application)\b/i.test(b))) score += 2;
  // Every field past the first two that a saved answer fills (pre-filled ones too): a profile / application form.
  score += Math.min(6, Math.max(0, (s.matchedFields ?? 0) - 2));
  if (/\b(apply|applying|application|apply now)\b/i.test(s.headings ?? '')) score += 2;
  // camelCase parts count as words ("?jobId=1014" → "job id").
  const url = normalize(decodeURIComponent(s.url.replace(/^https?:\/\/[^/]+/, '')).replace(/([a-z])([A-Z])/g, '$1 $2'));
  if (applyWords.some((w) => hasPhrase(url, w))) score += 1;
  return score;
}
