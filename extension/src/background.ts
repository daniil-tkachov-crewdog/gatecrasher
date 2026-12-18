// Service worker: the extension's sign-in (its own Supabase session), and from the Gatecrasher server the user's data +
// CV (each fill counts an application there), the admin settings and AI answers, and the triggers (toolbar icon, shortcut, floating button).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CvFile, ExtConfig, ExtState, FillData, ToBackground, ToContent } from './messages';

interface Conn {
  supabaseUrl: string;
  publishableKey: string;
  /** The Gatecrasher site, e.g. https://gatecrasher.onrender.com */
  apiBase: string;
}

const CONFIG_TTL_MS = 5 * 60_000;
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
  fills.clear();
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

// ── user data + CV (from the server, which counts the application) ─────────────────────────────────────────────────

interface Usage {
  plan: 'free' | 'pro';
  used: number;
  limit: number | null;
}

interface ServerFill {
  profile: FillData['profile'];
  cv: { path: string; name: string; type: string; base64?: string } | null;
  config: ExtConfig;
  usage: Usage;
}

/** The last CV file (the server sends it only when it changed). */
let cvCache: { path: string; file: CvFile } | null = null;
/** One server call per fill: every frame of the tab shares it. */
const FILL_TTL_MS = 30_000;
const fills = new Map<number, { at: number; data: Promise<FillData> }>();

function fillData(tabId: number | undefined, url: string): Promise<FillData> {
  const hit = tabId === undefined ? undefined : fills.get(tabId);
  if (hit && Date.now() - hit.at < FILL_TTL_MS) return hit.data;
  const data = api<ServerFill>('/extension/fill', { method: 'POST', body: JSON.stringify({ url, cvPath: cvCache?.path ?? null }) }).then(async (r) => {
    let cv: CvFile | null = null;
    if (r.cv?.base64) {
      cv = { name: r.cv.name, type: r.cv.type, base64: r.cv.base64 };
      cvCache = { path: r.cv.path, file: cv };
    } else if (r.cv && cvCache?.path === r.cv.path) cv = cvCache.file;
    if (tabId !== undefined && r.usage.limit !== null && hit === undefined)
      await notice(tabId, `Application counted: ${r.usage.used} of ${r.usage.limit} free applications used this month.`);
    return { profile: r.profile, cv, config: r.config };
  });
  if (tabId !== undefined) {
    fills.set(tabId, { at: Date.now(), data });
    data.catch(() => fills.delete(tabId));
  }
  return data;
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

chrome.tabs.onRemoved.addListener((tabId) => void fills.delete(tabId));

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
  fills.delete(tabId); // a new fill asks the server again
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
      return fillData(tabId, sender.tab?.url ?? sender.url ?? '');
    case 'aiAnswer':
      return api('/extension/answer', { method: 'POST', body: JSON.stringify({ fields: msg.fields, pageText: msg.pageText }) });
    case 'frameResult':
      if (tabId !== undefined) await send(tabId, { type: 'showResult', result: msg.result }, 0);
      return { ok: true };
    case 'formDetected':
      if (tabId !== undefined) await send(tabId, { type: 'showButton' }, 0);
      return { ok: true };
    case 'fillTab':
      if (tabId !== undefined) await fillTab(tabId);
      return { ok: true };
  }
}

chrome.runtime.onMessage.addListener((msg: ToBackground, sender, reply) => {
  handle(msg, sender).then(reply, (e: unknown) => reply({ error: e instanceof Error ? e.message : String(e) }));
  return true;
});

