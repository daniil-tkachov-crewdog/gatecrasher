// /api/settings — Settings tab (Workflow step settings, AI connectors, Email Connector).
// Ported from Job Spammer core/workflow/workflowSettings.ts, core/ai/aiSettings.ts, core/account/createAccountSettings.ts,
// core/email/emailConnector.ts. Secrets are encrypted at rest and never returned to the browser.
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { checkAiKey, maskSecret } from '@gatecrasher/scripts/shared';
import { DEFAULTS, TEXT_SETTINGS, describeSettingsChange, type SettingsSections } from '@gatecrasher/scripts/settings';
import { describeImapError, fetchInbox, resolveImapServer } from '@gatecrasher/scripts/email';
import type {
  AiConnectorInfo,
  CreateAccountSettings,
  EmailConnectorInfo,
  EmailProvider,
  WorkflowTextSetting,
} from '@gatecrasher/scripts/contracts';
import { userStore, HttpError, type UserStore } from '../lib/store.js';

type Body = Record<string, unknown>;
const body = (req: FastifyRequest): Body => (req.body && typeof req.body === 'object' ? (req.body as Body) : {});
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Workflow step sections saved as-is from the browser (after normalisation). */
const SIMPLE = { 'entry-data': 'entry_data', 'candidate-data': 'candidate_data', 'form-fields': 'form_fields', 'pdf-cv': 'pdf_cv', filter: 'filter', 'job-source': 'job_source' } as const;

async function createAccountInfo(s: UserStore): Promise<CreateAccountSettings> {
  const v = await s.get('create_account');
  return { ...v, hasPassword: await s.hasSecret('site_password') };
}

const aiInfo = (v: SettingsSections['ai_connector']): AiConnectorInfo => ({
  keyName: v.keyName,
  maskedKey: v.maskedKey,
  status: v.status,
  ...(v.message ? { message: v.message } : {}),
  model: v.model,
  models: v.models,
  webSearch: v.webSearch,
});

async function emailInfo(s: UserStore, v?: SettingsSections['email_connector']): Promise<EmailConnectorInfo> {
  const e = v ?? (await s.get('email_connector'));
  return {
    provider: e.provider,
    email: e.email,
    host: e.host,
    port: e.port,
    hasPassword: await s.hasSecret('email_password'),
    status: e.status,
    ...(e.message ? { message: e.message } : {}),
    lastSyncAt: e.lastSyncAt,
    syncing: false,
    messages: e.messages,
  };
}

/** Checks the mailbox and reads the newest inbox headers; stores the result. */
async function syncEmail(s: UserStore): Promise<EmailConnectorInfo> {
  const e = await s.get('email_connector');
  const password = await s.getSecret('email_password');
  if (!password) return emailInfo(s, await s.put('email_connector', { ...e, status: 'missing', message: '', messages: [], lastSyncAt: null }));
  try {
    const messages = await fetchInbox({ host: e.host, port: e.port, email: e.email, password });
    await s.log(`Email connector: ${e.email} synced`, `${messages.length} newest inbox messages read`);
    return emailInfo(s, await s.put('email_connector', { ...e, status: 'connected', message: '', messages, lastSyncAt: Date.now() }));
  } catch (err) {
    const r = describeImapError(err);
    await s.log(`Email connector: sync failed — ${e.email}`, r.text, 'warn');
    return emailInfo(s, await s.put('email_connector', { ...e, status: r.status, message: r.text }));
  }
}

export const settingsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  const store = (req: FastifyRequest) => userStore(app.supabase!, req.user!.id);

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: 'Something went wrong' });
  });

  // ---------- Workflow ----------
  app.get('/workflow', async (req) => {
    const s = store(req);
    const [entryData, candidateData, formFields, pdfCv, filter, jobSource, texts, aiOptions, createAccount, dashboard] = await Promise.all([
      s.get('entry_data'),
      s.get('candidate_data'),
      s.get('form_fields'),
      s.get('pdf_cv'),
      s.get('filter'),
      s.get('job_source'),
      s.get('text_settings'),
      s.get('ai_options'),
      createAccountInfo(s),
      s.get('dashboard'),
    ]);
    return { entryData, candidateData, formFields, pdfCv, filter, jobSource: jobSource.source, texts, aiOptions, createAccount, searchProcess: dashboard.searchProcess ?? 'ai' };
  });

  for (const [path, section] of Object.entries(SIMPLE)) {
    app.put(`/workflow/${path}`, async (req) => {
      const s = store(req);
      const saved = await s.put(section, section === 'job_source' ? { source: body(req).source } : body(req));
      const d = describeSettingsChange(section, saved);
      await s.log(d.message, d.details);
      return section === 'job_source' ? (saved as SettingsSections['job_source']).source : saved;
    });
  }

  /** Text setting (prompt / query) + optional model and web search of that step. */
  app.put<{ Params: { key: string } }>('/workflow/text/:key', async (req, reply) => {
    const key = req.params.key as WorkflowTextSetting;
    if (!(key in TEXT_SETTINGS)) return reply.code(404).send({ error: 'Unknown setting' });
    const s = store(req);
    const b = body(req);
    const label = TEXT_SETTINGS[key].label;
    let value: string | undefined;
    if (typeof b.value === 'string') {
      const texts = await s.get('text_settings');
      value = (await s.put('text_settings', { ...texts, [key]: b.value }))[key];
      await s.log(`Workflow settings saved: ${label}`, value);
    }
    let aiOptions;
    if (b.aiOptions && typeof b.aiOptions === 'object') {
      const all = await s.get('ai_options');
      aiOptions = (await s.put('ai_options', { ...all, [key]: b.aiOptions }))[key];
      const search = aiOptions.webSearch === null ? 'AI connectors default' : aiOptions.webSearch ? 'on' : 'off';
      await s.log(`Workflow settings saved: ${label} model`, `Model: ${aiOptions.model || 'AI connectors default'}; web search: ${search}`);
    }
    return { value, aiOptions };
  });

  app.put('/workflow/create-account', async (req) => {
    const s = store(req);
    const b = body(req);
    const password = text(b.password);
    if (password) await s.putSecret('site_password', password);
    const saved = await s.put('create_account', { enabled: b.enabled, codeWaitSec: b.codeWaitSec });
    const d = describeSettingsChange('create_account', saved, password ? 'new password stored' : 'password unchanged');
    await s.log(d.message, d.details);
    return createAccountInfo(s);
  });

  // ---------- AI connectors ----------
  app.get('/ai', async (req) => aiInfo(await store(req).get('ai_connector')));

  /** `apiKey` empty = keep the saved key and only update name / model / web search. A new key is checked right away. */
  app.put('/ai', async (req) => {
    const s = store(req);
    const b = body(req);
    const prev = await s.get('ai_connector');
    const newKey = text(b.apiKey).trim();
    const next = {
      ...prev,
      keyName: text(b.keyName).trim(),
      model: typeof b.model === 'string' ? b.model : prev.model,
      webSearch: typeof b.webSearch === 'boolean' ? b.webSearch : prev.webSearch,
    };
    if (!newKey && !prev.maskedKey) return aiInfo(await s.put('ai_connector', { ...DEFAULTS.ai_connector, keyName: next.keyName }));
    if (newKey) {
      await s.putSecret('ai_api_key', newKey);
      Object.assign(next, { maskedKey: maskSecret(newKey) }, await checkAiKey(newKey));
    }
    const saved = await s.put('ai_connector', next);
    await s.log(
      `AI connector saved: "${saved.keyName || 'Unnamed key'}"`,
      [newKey ? 'New API key stored' : 'Key unchanged', `Model: ${saved.model || 'not chosen'}`, `Web search: ${saved.webSearch ? 'on' : 'off'}`].join('\n'),
    );
    if (newKey) await s.log(saved.status === 'connected' ? 'AI connector: OpenAI connection OK' : `AI connector: ${saved.message}`, saved.status === 'connected' ? `${saved.models.length} models available` : '');
    return aiInfo(saved);
  });

  /** Re-checks the saved key (also refreshes the model list). */
  app.post('/ai/check', async (req) => {
    const s = store(req);
    const prev = await s.get('ai_connector');
    const result = await checkAiKey(await s.getSecret('ai_api_key'));
    return aiInfo(await s.put('ai_connector', { ...prev, ...result }));
  });

  // ---------- Email Connector ----------
  app.get('/email', async (req) => emailInfo(store(req)));

  /** Saves the mailbox (`password` empty = keep the saved one), then checks the connection and syncs. */
  app.put('/email', async (req) => {
    const s = store(req);
    const b = body(req);
    const provider = text(b.provider) as EmailProvider;
    const email = text(b.email).trim();
    const pass = text(b.password).trim();
    const { host, port } = resolveImapServer(provider, text(b.host), Number(b.port) || 993);
    const hasSaved = await s.hasSecret('email_password');
    if (!email || !host || (!pass && !hasSaved)) {
      const prev = await s.get('email_connector');
      return { ...(await emailInfo(s, prev)), status: 'missing', message: 'Email, password and server are required' } satisfies EmailConnectorInfo;
    }
    if (pass) await s.putSecret('email_password', pass);
    await s.put('email_connector', { provider, email, host, port, status: 'missing', message: '', lastSyncAt: null, messages: [] });
    await s.log(`Email connector saved: ${email}`, `Provider: ${provider}\nServer: ${host}:${port}\n${pass ? 'New password stored' : 'Password unchanged'}`);
    return syncEmail(s);
  });

  app.post('/email/sync', async (req) => syncEmail(store(req)));

  app.delete('/email', async (req) => {
    const s = store(req);
    const prev = await s.get('email_connector');
    await s.deleteSecret('email_password');
    const saved = await s.put('email_connector', DEFAULTS.email_connector);
    await s.log(`Email connector disconnected${prev.email ? `: ${prev.email}` : ''}`, 'Saved email and password removed');
    return emailInfo(s, saved);
  });
};
