// Service worker: the extension's sign-in (its own Supabase session), the user's data + CV from Supabase, the admin
// settings and AI answers from the Gatecrasher server, and the triggers (toolbar icon, shortcut, floating button).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { resolveSection } from '@gatecrasher/scripts/settings';
import { buildProfile } from '@gatecrasher/scripts/extension';
import type { CvFile, ExtConfig, ExtState, FillData, ToBackground, ToContent } from './messages';

interface Conn {
  supabaseUrl: string;
  publishableKey: string;
  /** The Gatecrasher site, e.g. https://gatecrasher.onrender.com */
  apiBase: string;
}

const CONFIG_TTL_MS = 5 * 60_000;
const CV_TTL_MS = 5 * 60_000;
const MENU_DETECT = 'gc-auto-detect';
const MENU_OPEN = 'gc-open-site';

// ── storage ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const local = {
  get: async <T>(k: string): Promise<T | undefined> => (await chrome.storage.local.get(k))[k] as T | undefined,
  set: (k: string, v: unknown) => chrome.storage.local.set({ [k]: v }),
  remove: (k: string) => chrome.storage.local.remove(k),
};

/** The site the downloaded zip came from (site.json, added by the server); null for a development build. */
let siteOrigin: Promise<string | null> | null = null;
function getSiteOrigin(): Promise<string | null> {
  siteOrigin ??= fetch(chrome.runtime.getURL('site.json'))
    .then((r) => (r.ok ? (r.json() as Promise<{ origin?: string }>) : ({} as { origin?: string })))
    .then((j) => (typeof j.origin === 'string' ? j.origin : null))
    .catch(() => null);
  return siteOrigin;
}

const isLocal = (origin: string) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

/** Only the Gatecrasher site may sign the extension in (any localhost for a development build). */
async function trustedSite(origin: string): Promise<boolean> {
  const site = await getSiteOrigin();
  return site ? origin === site : isLocal(origin);
}

// ── Supabase session ────────────────────────────────────────────────────────────────────────────────────────────────

let client: { key: string; sb: SupabaseClient } | null = null;

function supabaseFor(conn: Conn): SupabaseClient {
  const key = `${conn.supabaseUrl}|${conn.publishableKey}`;
  if (client?.key !== key) {
    const sb = createClient(conn.supabaseUrl, conn.publishableKey, {
      auth: {
        storage: { getItem: (k) => local.get<string>(k).then((v) => v ?? null), setItem: (k, v) => local.set(k, v), removeItem: (k) => local.remove(k) },
        persistSession: true,
        // The worker sleeps: getSession() refreshes an expired token when it is needed.
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    client = { key, sb };
  }
  return client.sb;
}

async function session(): Promise<{ conn: Conn; sb: SupabaseClient; token: string; userId: string } | null> {
  const conn = await local.get<Conn>('conn');
  if (!conn) return null;
  const sb = supabaseFor(conn);
  const { data } = await sb.auth.getSession();
  if (!data.session) return null;
  return { conn, sb, token: data.session.access_token, userId: data.session.user.id };
}

async function connect(msg: Extract<ToBackground, { type: 'connect' }>, senderOrigin: string): Promise<{ ok: true }> {
  if (!(await trustedSite(senderOrigin)) || msg.apiBase !== senderOrigin) throw new Error('This site cannot connect the extension');
  const conn: Conn = { supabaseUrl: msg.supabaseUrl, publishableKey: msg.publishableKey, apiBase: msg.apiBase };
  const sb = supabaseFor(conn);
  await sb.auth.signOut({ scope: 'local' }).catch(() => undefined);
  const { error } = await sb.auth.verifyOtp({ type: 'magiclink', token_hash: msg.tokenHash });
  if (error) throw new Error(error.message);
  await local.set('conn', conn);
  configCache = null;
  cvCache = null;
  return { ok: true };
}

// ── server API ──────────────────────────────────────────────────────────────────────────────────────────────────────

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const s = await session();
  if (!s) throw new Error('not_connected');
  const res = await fetch(`${s.conn.apiBase}/api${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${s.token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new Error(body?.error ?? `Gatecrasher answered ${res.status}`);
  return body as T;
}

let configCache: { at: number; config: ExtConfig } | null = null;

async function getConfig(): Promise<ExtConfig> {
  if (configCache && Date.now() - configCache.at < CONFIG_TTL_MS) return configCache.config;
  const config = await api<ExtConfig>('/extension/config');
  configCache = { at: Date.now(), config };
  return config;
}

// ── user data + CV (Supabase, row-level security: own rows only) ─────────────────────────────────────────────────────

let cvCache: { at: number; path: string; file: CvFile } | null = null;

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function fillData(): Promise<FillData> {
  const s = await session();
  if (!s) throw new Error('not_connected');
  const [config, settings, cvRow] = await Promise.all([
    getConfig(),
    s.sb.from('user_settings').select('section, value').eq('user_id', s.userId).in('section', ['extension_answers', 'personal_info', 'cv_profile']),
    s.sb.from('cvs').select('storage_path, title').eq('user_id', s.userId).eq('kind', 'base').order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (settings.error) throw new Error(settings.error.message);
  const saved = new Map((settings.data ?? []).map((r) => [r.section as string, r.value as unknown]));
  const answers = resolveSection('extension_answers', saved.get('extension_answers'));
  const personal = resolveSection('personal_info', saved.get('personal_info'));
  const cvProfile = resolveSection('cv_profile', saved.get('cv_profile'));

  let cv: CvFile | null = null;
  const path = cvRow.data?.storage_path as string | undefined;
  if (path) {
    if (cvCache && cvCache.path === path && Date.now() - cvCache.at < CV_TTL_MS) cv = cvCache.file;
    else {
      const { data: blob } = await s.sb.storage.from('cvs').download(path);
      if (blob) {
        const name = path.split('/').pop() || 'CV.pdf';
        cv = { name, type: blob.type || (name.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf'), base64: await blobToBase64(blob) };
        cvCache = { at: Date.now(), path, file: cv };
      }
    }
  }
  return { profile: buildProfile(answers, personal, cvProfile.cvText), cv, config };
}

// ── triggers ────────────────────────────────────────────────────────────────────────────────────────────────────────

const send = (tabId: number, msg: ToContent, frameId?: number) =>
  chrome.tabs.sendMessage(tabId, msg, frameId === undefined ? {} : { frameId }).catch(() => undefined);

async function notice(tabId: number, text: string, link?: string) {
  await send(tabId, link ? { type: 'notice', text, link } : { type: 'notice', text }, 0);
}

/** Makes sure the content script runs in every frame (pages opened before the extension was installed have none). */
async function ensureContent(tabId: number): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] });
    return true;
  } catch {
    return false;
  }
}

interface Usage {
  plan: 'free' | 'pro';
  used: number;
  limit: number | null;
}

/**
 * Tabs whose form the extension filled: their next submit counts as one application (then disarmed). Kept in
 * chrome.storage.session, since the service worker may sleep while the user checks the form.
 */
const armKey = (tabId: number) => `armed:${tabId}`;
const arm = (tabId: number) => chrome.storage.session.set({ [armKey(tabId)]: true });
const disarm = (tabId: number) => chrome.storage.session.remove(armKey(tabId));

async function submitted(tabId: number, url: string) {
  const key = armKey(tabId);
  if (!(await chrome.storage.session.get(key))[key]) return;
  await disarm(tabId);
  try {
    const u = await api<Usage>('/extension/submit', { method: 'POST', body: JSON.stringify({ url }) });
    if (u.limit !== null) await notice(tabId, `Application counted: ${u.used} of ${u.limit} free applications used this month.`);
  } catch (e) {
    await notice(tabId, e instanceof Error ? e.message : 'Could not count this application');
  }
}

chrome.tabs.onRemoved.addListener((tabId) => void disarm(tabId));

async function fillTab(tabId: number) {
  if (!(await ensureContent(tabId))) return;
  const s = await session();
  if (!s) {
    const site = await getSiteOrigin();
    await notice(tabId, 'Connect the extension first: open the Extension tab on Gatecrasher and click “Connect extension”.', site ? `${site}/app/extension` : undefined);
    return;
  }
  try {
    const config = await getConfig();
    if (!config.enabled) return void (await notice(tabId, 'The Gatecrasher extension is switched off for now.'));
    const usage = await api<Usage>('/extension/usage');
    if (usage.limit !== null && usage.used >= usage.limit) {
      return void (await notice(tabId, `You have used all ${usage.limit} free applications this month. Upgrade to Pro for unlimited applications.`, `${s.conn.apiBase}/pricing`));
    }
  } catch (e) {
    return void (await notice(tabId, e instanceof Error ? e.message : 'Could not reach Gatecrasher'));
  }
  await send(tabId, { type: 'fill' });
}

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) void fillTab(tab.id);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'fill-form') return;
  if (tab?.id !== undefined) return void fillTab(tab.id);
  void chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => t?.id !== undefined && fillTab(t.id));
});

async function setupMenus() {
  const detect = (await local.get<boolean>('autoDetect')) ?? true;
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: MENU_DETECT, title: 'Show the Autofill button on application forms', type: 'checkbox', checked: detect, contexts: ['action'] });
  chrome.contextMenus.create({ id: MENU_OPEN, title: 'Open Gatecrasher (answers, connect)', contexts: ['action'] });
}
chrome.runtime.onInstalled.addListener(() => void setupMenus());
chrome.runtime.onStartup.addListener(() => void setupMenus());
chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === MENU_DETECT) void local.set('autoDetect', info.checked === true);
  if (info.menuItemId === MENU_OPEN) {
    void Promise.all([local.get<Conn>('conn'), getSiteOrigin()]).then(([conn, site]) => {
      const base = conn?.apiBase ?? site;
      if (base) void chrome.tabs.create({ url: `${base}/app/extension` });
    });
  }
});

// ── messages from the content scripts ───────────────────────────────────────────────────────────────────────────────

async function state(senderOrigin: string): Promise<ExtState> {
  const [s, trusted] = await Promise.all([session(), trustedSite(senderOrigin)]);
  // Once connected, only the connected site is "the site" (a development build trusts every localhost).
  const site = trusted && (!s || senderOrigin === s.conn.apiBase);
  if (!s) return { connected: false, isSite: site, detect: false, config: null };
  const config = await getConfig().catch(() => null);
  const userDetect = (await local.get<boolean>('autoDetect')) ?? true;
  return { connected: true, isSite: site, detect: !!config && config.enabled && config.autoDetect && userDetect, config };
}

async function handle(msg: ToBackground, sender: chrome.runtime.MessageSender): Promise<unknown> {
  const tabId = sender.tab?.id;
  const origin = sender.origin ?? (sender.url ? new URL(sender.url).origin : '');
  switch (msg.type) {
    case 'state':
      return state(origin);
    case 'connect':
      return connect(msg, origin);
    case 'fillData':
      return fillData();
    case 'aiAnswer':
      return api('/extension/answer', { method: 'POST', body: JSON.stringify({ fields: msg.fields, pageText: msg.pageText }) });
    case 'frameResult':
      if (tabId !== undefined && msg.result.script + msg.result.ai + msg.result.cv > 0) await arm(tabId);
      if (tabId !== undefined) await send(tabId, { type: 'showResult', result: msg.result }, 0);
      return { ok: true };
    case 'formDetected':
      if (tabId !== undefined) await send(tabId, { type: 'showButton' }, 0);
      return { ok: true };
    case 'fillTab':
      if (tabId !== undefined) await fillTab(tabId);
      return { ok: true };
    case 'submitted':
      if (tabId !== undefined) await submitted(tabId, msg.url);
      return { ok: true };
  }
}

chrome.runtime.onMessage.addListener((msg: ToBackground, sender, reply) => {
  handle(msg, sender).then(reply, (e: unknown) => reply({ error: e instanceof Error ? e.message : String(e) }));
  return true;
});

