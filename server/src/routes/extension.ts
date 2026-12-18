// /api/extension — the Chrome extension: its settings (Admin → Extension), the user's saved answers (Extension tab), the
// AI answers for the fields its script could not fill, and the extension download (zip with this site's address in it).
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { FastifyPluginAsync } from 'fastify';
import { askAi } from '@gatecrasher/scripts/shared';
import { extractJson } from '@gatecrasher/scripts/shared';
import { AI_ANSWER_FORMAT, MAX_AI_FIELDS, buildAnswerPrompt, cleanAiAnswers, type AiField } from '@gatecrasher/scripts/extension';
import { config } from '../config.js';
import { HttpError, userStore } from '../lib/store.js';
import { aiRateLimit, useAiQuota } from '../lib/ai-quota.js';
import { getStepSettings } from '../lib/admin-store.js';
import { aiCredentials } from '../lib/workflow.js';
import { zip } from '../lib/zip.js';
import { siteOrigin } from '../lib/billing.js';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The extension's monthly usage: Free = `limit` submitted applications per calendar month (UTC), Pro = unlimited (null).
 *  A paused Pro subscription counts as Free until it resumes. */
export interface ExtensionUsage {
  plan: 'free' | 'pro';
  used: number;
  limit: number | null;
}

export async function extensionUsage(db: SupabaseClient, userId: string): Promise<ExtensionUsage> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const [user, count, settings] = await Promise.all([
    db.from('users').select('plan, subscription_paused_until').eq('id', userId).single(),
    db.from('extension_submissions').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', monthStart),
    getStepSettings(db, 'extension'),
  ]);
  if (user.error) throw user.error;
  if (count.error) throw count.error;
  const pausedUntil = user.data.subscription_paused_until as string | null;
  const paused = Boolean(pausedUntil && new Date(pausedUntil).getTime() > Date.now());
  const plan = user.data.plan === 'pro' && !paused ? 'pro' : 'free';
  return { plan, used: count.count ?? 0, limit: plan === 'pro' ? null : settings.freeMonthlySubmits };
}

const overLimit = (u: ExtensionUsage) => u.limit !== null && u.used >= u.limit;
const limitMessage = (u: ExtensionUsage) => `You have used all ${u.limit} free applications this month. Upgrade to Pro for unlimited applications.`;

const KINDS = new Set(['text', 'email', 'tel', 'url', 'number', 'date', 'textarea', 'select', 'radio', 'checkbox', 'file', 'combobox']);

/** The fields the extension sends, cleaned (never trust the page). */
function cleanFields(v: unknown): AiField[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, MAX_AI_FIELDS)
    .map((f) => (f && typeof f === 'object' ? (f as Record<string, unknown>) : {}))
    .map((f) => ({
      id: String(f.id ?? '').slice(0, 40),
      label: String(f.label ?? '').slice(0, 500),
      kind: (KINDS.has(String(f.kind)) ? String(f.kind) : 'text') as AiField['kind'],
      options: Array.isArray(f.options) ? f.options.slice(0, 100).map((o) => String(o).slice(0, 200)) : [],
      required: f.required === true,
    }))
    .filter((f) => f.id && f.label.trim());
}

async function listFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await listFiles(p)));
    else out.push(p);
  }
  return out;
}

export const extensionRoutes: FastifyPluginAsync = async (app) => {
  const db = () => app.supabase!;

  /** The extension as a zip ("Load unpacked"); site.json tells it which site may hand it a sign-in. */
  app.get('/download', async (req, reply) => {
    const origin = siteOrigin(req);
    let files: string[];
    try {
      files = await listFiles(config.extensionDist);
    } catch {
      throw new HttpError(503, 'The extension is not built on this server yet');
    }
    const entries = await Promise.all(
      files.map(async (file) => {
        const path = relative(config.extensionDist, file);
        return { path: `gatecrasher-extension/${path}`, data: await readFile(file) };
      }),
    );
    entries.push({ path: 'gatecrasher-extension/site.json', data: Buffer.from(JSON.stringify({ origin })) });
    reply.header('Content-Type', 'application/zip').header('Content-Disposition', 'attachment; filename="gatecrasher-extension.zip"').header('Cache-Control', 'no-cache');
    return reply.send(zip(entries));
  });

  /**
   * Sign-in hand-off: a one-time magic-link token the website passes to the extension, which exchanges it for its own
   * Supabase session (sharing the website's refresh token would sign one of them out).
   */
  app.post('/connect', { preHandler: app.requireAuth }, async (req) => {
    const { data, error } = await db().auth.admin.generateLink({ type: 'magiclink', email: req.user!.email });
    if (error || !data.properties?.hashed_token) throw new HttpError(500, 'Could not connect the extension');
    await userStore(db(), req.user!.id).log('Extension connected');
    return { tokenHash: data.properties.hashed_token };
  });

  /** What the extension's script needs (no prompts). */
  app.get('/config', { preHandler: app.requireAuth }, async () => {
    const { answer: _answer, ...rest } = await getStepSettings(db(), 'extension');
    return rest;
  });

  /** This month's submitted applications and the plan's limit (the extension checks it before filling). */
  app.get('/usage', { preHandler: app.requireAuth }, async (req) => extensionUsage(db(), req.user!.id));

  /** The user submitted a form the extension filled: counts one application towards the monthly limit. */
  app.post('/submit', { preHandler: app.requireAuth }, async (req) => {
    const userId = req.user!.id;
    const usage = await extensionUsage(db(), userId);
    if (overLimit(usage)) throw new HttpError(402, limitMessage(usage));
    const url = String((req.body as { url?: unknown } | null)?.url ?? '').slice(0, 2000);
    const { error } = await db().from('extension_submissions').insert({ user_id: userId, url });
    if (error) throw error;
    await userStore(db(), userId).log('Extension: application submitted', url);
    return { ...usage, used: usage.used + 1 };
  });

  app.get('/answers', { preHandler: app.requireAuth }, async (req) => userStore(db(), req.user!.id).get('extension_answers'));

  app.put('/answers', { preHandler: app.requireAuth }, async (req) => {
    const s = userStore(db(), req.user!.id);
    const saved = await s.put('extension_answers', req.body);
    await s.log('Extension answers saved');
    return saved;
  });

  /** AI answers for the fields the script could not fill. Charges the admin's tokens per AI fill. */
  app.post('/answer', { preHandler: app.requireAuth, config: aiRateLimit(30) }, async (req) => {
    const body = (req.body ?? {}) as { fields?: unknown; pageText?: unknown };
    const fields = cleanFields(body.fields);
    if (!fields.length) return { answers: [], tokens: null };

    const settings = await getStepSettings(db(), 'extension');
    if (!settings.enabled) throw new HttpError(403, 'The extension is switched off');
    const userId = req.user!.id;
    const usage = await extensionUsage(db(), userId);
    if (overLimit(usage)) throw new HttpError(402, limitMessage(usage));
    const cost = settings.tokensPerAiFill;
    if (cost > 0) {
      const { data, error } = await db().from('users').select('tokens').eq('id', userId).single();
      if (error) throw error;
      if ((data.tokens as number) < cost) throw new HttpError(402, `Not enough tokens: AI fill costs ${cost}`);
    }

    const s = userStore(db(), userId);
    const [answers, personal, cv] = await Promise.all([s.get('extension_answers'), s.get('personal_info'), s.get('cv_profile')]);
    const prompt = buildAnswerPrompt(settings.answer.prompt, { answers, personal, cvText: cv.cvText, pageText: String(body.pageText ?? ''), fields });
    useAiQuota(userId, 'extensionAnswer');
    const creds = await aiCredentials(db());
    let raw: unknown;
    try {
      const res = await askAi(creds, prompt, {
        format: AI_ANSWER_FORMAT,
        model: settings.answer.model,
        ...(settings.answer.webSearch === null ? {} : { webSearch: settings.answer.webSearch }),
      });
      raw = JSON.parse(extractJson(res.output));
    } catch (err) {
      await s.log('Extension: AI fill failed', err instanceof Error ? err.message : String(err), 'error');
      throw new HttpError(502, 'The AI could not answer: try again');
    }

    let tokens: number | null = null;
    if (cost > 0) {
      const { data } = await db().from('users').select('tokens').eq('id', userId).single();
      tokens = Math.max(0, ((data?.tokens as number | undefined) ?? 0) - cost);
      const { error } = await db().from('users').update({ tokens }).eq('id', userId);
      if (error) throw error;
    }
    const cleaned = cleanAiAnswers(raw, fields);
    await s.log('Extension: AI filled fields', `${cleaned.filter((a) => a.value).length} of ${fields.length} answered${cost ? `, ${cost} token(s)` : ''}`);
    return { answers: cleaned, tokens };
  });
};
