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
  const url = normalize(decodeURIComponent(s.url.replace(/^https?:\/\/[^/]+/, '')));
  if (applyWords.some((w) => hasPhrase(url, w))) score += 1;
  return score;
}
