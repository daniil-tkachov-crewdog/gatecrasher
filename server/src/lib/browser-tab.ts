// The user's Browser tab: one headless Chromium page per user, shown live on the web Browser tab. Ported from Job
// Spammer core/browser/browserController.ts + the Electron <webview> (Electron → Playwright + CDP screencast).
// - The workflow drives it (ctx.page()); the user watches it (screencast frames over SSE) and takes over (mouse,
//   keyboard, address bar) when needed.
// - "Action required": the workflow waits until the user clicks "Done" or the page moves on, or the run stops.
// - Links that open a new tab/window load in this tab instead.
// - Cookies / logins are kept between runs; the page closes after IDLE_MS with no viewer and no run (its cookies are
//   kept in memory and restored on reopen; a server restart clears them).
import type { BrowserContext, CDPSession, Page } from 'playwright-core';
import { assertPublicUrl, closeBrowser, getBrowser, newChromeContext } from '@gatecrasher/scripts/shared';

export const HOME_URL = 'https://www.google.com';
export const VIEWPORT = { width: 1280, height: 900 } as const;

const IDLE_MS = 10 * 60_000;
const POLL_MS = 2_000;
const JPEG_QUALITY = 60;

export interface TabState {
  url: string;
  loading: boolean;
  /** Message while the user must act (captcha, login...), null otherwise. */
  action: string | null;
  /** The banner also offers "Skip this application". */
  skippable: boolean;
}

export type TabEvent = { type: 'state'; state: TabState } | { type: 'frame'; data: string };
type Viewer = (e: TabEvent) => void;
type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

/** Input from the live view. x / y are 0..1 of the view (scaled to the viewport here). */
export type TabInput =
  | { type: 'mousedown' | 'mouseup' | 'mousemove'; x: number; y: number; button?: 'left' | 'right' | 'middle' }
  | { type: 'wheel'; x: number; y: number; dx: number; dy: number }
  | { type: 'key'; key: string }
  | { type: 'text'; text: string };

interface Tab {
  context: BrowserContext | null;
  page: Promise<Page> | null;
  cdp: CDPSession | null;
  viewers: Set<Viewer>;
  state: TabState;
  confirmed: boolean;
  skipped: boolean;
  /** Workflow runs using the tab (never closed for idleness while > 0). */
  holds: number;
  lastUsed: number;
  storage: StorageState | undefined;
  screencasting: boolean;
  lastFrame: string | null;
  /** Input events run one after another. */
  input: Promise<unknown>;
}

const tabs = new Map<string, Tab>();

const tabOf = (userId: string): Tab => {
  let t = tabs.get(userId);
  if (!t)
    tabs.set(
      userId,
      (t = {
        context: null,
        page: null,
        cdp: null,
        viewers: new Set(),
        state: { url: '', loading: false, action: null, skippable: false },
        confirmed: false,
        skipped: false,
        holds: 0,
        lastUsed: Date.now(),
        storage: undefined,
        screencasting: false,
        lastFrame: null,
        input: Promise.resolve(),
      }),
    );
  return t;
};

const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

const emit = (t: Tab, e: TabEvent) => t.viewers.forEach((v) => v(e));

function setState(t: Tab, patch: Partial<TabState>): void {
  t.state = { ...t.state, ...patch };
  emit(t, { type: 'state', state: t.state });
}

async function syncScreencast(t: Tab): Promise<void> {
  const want = t.viewers.size > 0;
  if (!t.cdp || want === t.screencasting) return;
  t.screencasting = want;
  await (want
    ? t.cdp.send('Page.startScreencast', { format: 'jpeg', quality: JPEG_QUALITY, maxWidth: VIEWPORT.width, maxHeight: VIEWPORT.height })
    : t.cdp.send('Page.stopScreencast')
  ).catch(() => (t.screencasting = !want));
}

async function open(t: Tab): Promise<Page> {
  // A real desktop Chrome identity (user agent, client hints, UK language / time zone, automation signs hidden).
  const context = await newChromeContext(await getBrowser(), { viewport: VIEWPORT, acceptDownloads: false, ...(t.storage ? { storageState: t.storage } : {}) });
  t.context = context;
  const page = await context.newPage();
  const isMain = (f: unknown) => f === page.mainFrame();

  // New tab / window → load its URL here instead.
  page.on('popup', (p) => {
    void p
      .waitForURL(/^https?:/i, { waitUntil: 'commit', timeout: 15_000 })
      .then(() => page.goto(p.url()))
      .catch(() => undefined)
      .finally(() => void p.close().catch(() => undefined));
  });
  page.on('framenavigated', (f) => isMain(f) && setState(t, { url: f.url() }));
  page.on('request', (r) => r.isNavigationRequest() && isMain(r.frame()) && setState(t, { loading: true }));
  page.on('requestfailed', (r) => r.isNavigationRequest() && isMain(r.frame()) && setState(t, { loading: false }));
  page.on('load', () => setState(t, { loading: false }));
  page.on('close', () => {
    if (t.context !== context) return;
    t.context = null;
    t.page = null;
    t.cdp = null;
    t.screencasting = false;
    setState(t, { loading: false });
  });

  const cdp = await context.newCDPSession(page);
  t.cdp = cdp;
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
    t.lastFrame = data;
    emit(t, { type: 'frame', data });
  });
  await syncScreencast(t);
  return page;
}

async function close(t: Tab): Promise<void> {
  const context = t.context;
  if (!context) return;
  t.storage = await context.storageState().catch(() => t.storage);
  t.context = null;
  t.page = null;
  t.cdp = null;
  t.screencasting = false;
  t.lastFrame = null;
  await context.close().catch(() => undefined);
}

/**
 * Frees Chromium's memory: saves every tab's cookies, closes the whole browser and lets the next use start a fresh
 * one (the tabs reopen with their cookies on the next page()). A page a run is using fails once; the run goes on.
 */
export async function recycleBrowser(): Promise<void> {
  await Promise.all([...tabs.values()].map((t) => close(t)));
  await closeBrowser();
}

// Idle tabs (no viewer, no run) close; their cookies stay in memory.
setInterval(() => {
  for (const t of tabs.values())
    if (t.context && !t.viewers.size && !t.holds && Date.now() - t.lastUsed > IDLE_MS) void close(t);
}, 60_000).unref();

/** The user's page, opened on first use (Google when opened for the user, blank when opened for the workflow). */
function page(userId: string, home = false): Promise<Page> {
  const t = tabOf(userId);
  t.lastUsed = Date.now();
  if (!t.page) {
    t.page = open(t).then(async (p) => {
      if (home) await p.goto(HOME_URL).catch(() => undefined);
      return p;
    });
    t.page.catch(() => (t.page = null));
  }
  return t.page;
}

const KEYS: Record<string, string> = { ' ': 'Space', Esc: 'Escape', Del: 'Delete', Spacebar: 'Space' };

export const browserTab = {
  page: (userId: string) => page(userId),

  state: (userId: string): TabState => tabOf(userId).state,

  /** Live view: sends the state and the last frame now, then every change. Returns the unsubscribe function. */
  watch(userId: string, viewer: Viewer): () => void {
    const t = tabOf(userId);
    t.viewers.add(viewer);
    viewer({ type: 'state', state: t.state });
    if (t.lastFrame) viewer({ type: 'frame', data: t.lastFrame });
    void page(userId, true).then(() => syncScreencast(t), () => undefined);
    return () => {
      t.viewers.delete(viewer);
      t.lastUsed = Date.now();
      void syncScreencast(t);
    };
  },

  /** A workflow run uses the tab: it is not closed for idleness until `release`. */
  retain(userId: string): void {
    tabOf(userId).holds++;
  },
  release(userId: string): void {
    const t = tabOf(userId);
    t.holds = Math.max(0, t.holds - 1);
    t.lastUsed = Date.now();
  },

  /** Stops the page load in progress (used when the workflow is stopped). */
  async interrupt(userId: string): Promise<void> {
    await tabs.get(userId)?.cdp?.send('Page.stopLoading').catch(() => undefined);
  },

  async navigate(userId: string, url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) throw new Error('Only http(s) addresses can be opened');
    await assertPublicUrl(url);
    const p = await page(userId);
    void p.goto(url).catch(() => undefined);
  },

  async history(userId: string, action: 'back' | 'forward' | 'reload' | 'home'): Promise<void> {
    const p = await page(userId);
    const go =
      action === 'back' ? p.goBack() : action === 'forward' ? p.goForward() : action === 'reload' ? p.reload() : p.goto(HOME_URL);
    void go.catch(() => undefined);
  },

  /** Mouse / keyboard from the live view, applied in order. */
  input(userId: string, e: TabInput): Promise<void> {
    const t = tabOf(userId);
    t.lastUsed = Date.now();
    const at = (v: number, max: number) => Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * max);
    const apply = async () => {
      const p = await page(userId);
      switch (e.type) {
        case 'mousedown':
        case 'mouseup':
        case 'mousemove': {
          await p.mouse.move(at(e.x, VIEWPORT.width), at(e.y, VIEWPORT.height));
          const button = e.button ?? 'left';
          if (e.type === 'mousedown') await p.mouse.down({ button });
          if (e.type === 'mouseup') await p.mouse.up({ button });
          return;
        }
        case 'wheel':
          await p.mouse.move(at(e.x, VIEWPORT.width), at(e.y, VIEWPORT.height));
          await p.mouse.wheel(Number(e.dx) || 0, Number(e.dy) || 0);
          return;
        case 'key': {
          const parts = String(e.key).split('+');
          const key = parts.pop() ?? '';
          await p.keyboard.press([...parts, KEYS[key] ?? key].join('+'));
          return;
        }
        case 'text':
          await p.keyboard.insertText(String(e.text).slice(0, 10_000));
      }
    };
    const run = t.input.then(apply, apply);
    t.input = run.catch(() => undefined);
    return run.catch(() => undefined);
  },

  /**
   * Shows the "Action required" banner and waits until the user clicks "Done" (→ 'done') or "Skip this application"
   * (→ 'skip', only when `skippable`), `isDone()` is true (checked every 2 s, → 'done'), `timeoutMs` passes
   * (→ 'timeout') or the run is stopped (→ 'stopped').
   */
  async waitForUser(
    userId: string,
    message: string,
    isDone: () => Promise<boolean>,
    signal: AbortSignal,
    opts: { timeoutMs?: number; skippable?: boolean } = {},
  ): Promise<'done' | 'skip' | 'timeout' | 'stopped'> {
    const t = tabOf(userId);
    t.confirmed = false;
    t.skipped = false;
    const end = opts.timeoutMs ? Date.now() + opts.timeoutMs : Infinity;
    setState(t, { action: message, skippable: !!opts.skippable });
    try {
      while (!signal.aborted) {
        await sleep(POLL_MS, signal);
        if (t.confirmed) return 'done';
        if (t.skipped) return 'skip';
        if (!signal.aborted && (await isDone().catch(() => false))) return 'done';
        if (Date.now() >= end) return 'timeout';
      }
      return 'stopped';
    } finally {
      if (t.state.action === message) setState(t, { action: null, skippable: false });
    }
  },

  /** The user clicked "Skip this application" in the banner. False if nothing skippable was waiting. */
  skip(userId: string): boolean {
    const t = tabs.get(userId);
    if (!t?.state.action || !t.state.skippable) return false;
    t.skipped = true;
    return true;
  },

  /** The user clicked "Done" in the banner. False if nothing was waiting. */
  confirm(userId: string): boolean {
    const t = tabs.get(userId);
    if (!t?.state.action) return false;
    t.confirmed = true;
    return true;
  },
};
