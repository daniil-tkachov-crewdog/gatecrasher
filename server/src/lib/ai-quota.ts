// Limits on user-triggered AI calls, so nobody can run up the AI bill.
// Burst limits (per minute) use @fastify/rate-limit; the daily cap per user is counted here, in memory
// (one server process; the count starts again at midnight UTC or after a restart).
import type { FastifyRequest } from 'fastify';
import { HttpError } from './store.js';

/** Per-route burst limit, keyed by the signed-in session (or the IP when there is none). */
export const aiRateLimit = (max: number) => ({
  rateLimit: {
    max,
    timeWindow: '1 minute',
    keyGenerator: (req: FastifyRequest) => req.headers.authorization ?? req.ip,
    errorResponseBuilder: () => ({ statusCode: 429, error: 'Too many AI requests: wait a minute and try again' }),
  },
});

/** Daily AI calls per user. Far above normal use; only scripted abuse reaches them. */
export const AI_DAILY_LIMITS = {
  /** Extension AI fills: one per application page with unfilled fields (≈ 50+ applications a day). */
  extensionAnswer: 400,
  /** Job title suggestions on the dashboard. */
  suggestTitles: 60,
} as const;

type Kind = keyof typeof AI_DAILY_LIMITS;
let day = '';
const counts = new Map<string, number>();

/** Counts one AI call for the user; throws 429 once today's cap is reached. */
export function useAiQuota(userId: string, kind: Kind): void {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    counts.clear();
  }
  const key = `${kind}:${userId}`;
  const n = counts.get(key) ?? 0;
  if (n >= AI_DAILY_LIMITS[kind]) throw new HttpError(429, 'Daily AI limit reached: try again tomorrow');
  counts.set(key, n + 1);
}
