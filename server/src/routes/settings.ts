// /api/settings — Settings tab: Applications (the user's own account email / password, CV retention, SMTP server),
// Where to look, Email Connector. Workflow rules, prompts and AI models are admin settings (/api/admin).
// Secrets are encrypted at rest and never returned to the browser.
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { DEFAULTS, describeSettingsChange, type SettingsSections } from '@gatecrasher/scripts/settings';
import { describeImapError, fetchInbox, resolveImapServer } from '@gatecrasher/scripts/email';
import type { ApplicationsSettings, CreateAccountSettings, EmailConnectorInfo, EmailProvider } from '@gatecrasher/scripts/contracts';
import { userStore, type UserStore } from '../lib/store.js';

type Body = Record<string, unknown>;
const body = (req: FastifyRequest): Body => (req.body && typeof req.body === 'object' ? (req.body as Body) : {});
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

async function createAccountInfo(s: UserStore): Promise<CreateAccountSettings> {
  const v = await s.get('create_account');
  return { ...v, hasPassword: await s.hasSecret('site_password') };
}

async function applicationsInfo(s: UserStore): Promise<ApplicationsSettings> {
  const [account, pdfCv, apply] = await Promise.all([createAccountInfo(s), s.get('pdf_cv'), s.get('apply')]);
  return { account, pdfCv, apply };
}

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

  // ---------- Applications ----------
  app.get('/applications', async (req) => applicationsInfo(store(req)));

  /** Website account email / password. `password` empty = keep the saved one. */
  app.put('/applications/account', async (req) => {
    const s = store(req);
    const b = body(req);
    const password = text(b.password);
    if (password) await s.putSecret('site_password', password);
    const saved = await s.put('create_account', { email: b.email, generatePassword: b.generatePassword });
    const d = describeSettingsChange('create_account', saved, password ? 'new password stored' : 'password unchanged');
    await s.log(d.message, d.details);
    return applicationsInfo(s);
  });

  app.put('/applications/cv', async (req) => {
    const s = store(req);
    const saved = await s.put('pdf_cv', body(req));
    const d = describeSettingsChange('pdf_cv', saved);
    await s.log(d.message, d.details);
    return applicationsInfo(s);
  });

  app.put('/applications/smtp', async (req) => {
    const s = store(req);
    const saved = await s.put('apply', body(req));
    const d = describeSettingsChange('apply', saved);
    await s.log(d.message, d.details);
    return applicationsInfo(s);
  });

  // ---------- Where to look (Dashboard) ----------
  app.get('/job-source', async (req) => (await store(req).get('job_source')).source);

  app.put('/job-source', async (req) => {
    const s = store(req);
    const saved: SettingsSections['job_source'] = await s.put('job_source', { source: body(req).source });
    const d = describeSettingsChange('job_source', saved);
    await s.log(d.message, d.details);
    return saved.source;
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
