// A real desktop Chrome identity for the headless browser, so websites treat it like a person's browser instead of
// blocking a bot: Windows Chrome user agent and client hints (no "HeadlessChrome"), UK language and time zone, and the
// in-page signs of automation hidden (navigator.webdriver, empty plugins, missing window.chrome, software WebGL).
import { guardContext } from './net-guard';
import type { Browser, BrowserContext, BrowserContextOptions } from 'playwright-core';

export const LOCALE = 'en-GB';
export const TIMEZONE = 'Europe/London';

/** Major version of the Chromium that runs (the identity matches it, so it never looks out of date). */
function majorOf(browser: Browser): string {
  return /^(\d+)/.exec(browser.version())?.[1] ?? '140';
}

/** The User-Agent of desktop Chrome on Windows for this Chromium version. */
export function chromeUserAgent(major: string): string {
  return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

/** Context options of a real Chrome: user agent, client hints, language, time zone, screen. */
export function chromeContextOptions(browser: Browser): BrowserContextOptions {
  const major = majorOf(browser);
  return {
    userAgent: chromeUserAgent(major),
    locale: LOCALE,
    timezoneId: TIMEZONE,
    colorScheme: 'light',
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
    javaScriptEnabled: true,
    extraHTTPHeaders: {
      'Accept-Language': 'en-GB,en;q=0.9',
      'sec-ch-ua': `"Google Chrome";v="${major}", "Chromium";v="${major}", "Not_A Brand";v="24"`,
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
    },
  };
}

// Runs in every page before its own scripts: hides what gives a headless, automated Chromium away.
const HIDE_AUTOMATION_JS = (major: string) => `(() => {
  const def = (obj, key, value) => { try { Object.defineProperty(obj, key, { get: () => value, configurable: true }) } catch {} }
  def(Navigator.prototype, 'webdriver', undefined)
  def(Navigator.prototype, 'languages', ['en-GB', 'en'])
  def(Navigator.prototype, 'language', 'en-GB')
  def(Navigator.prototype, 'platform', 'Win32')
  def(Navigator.prototype, 'vendor', 'Google Inc.')
  def(Navigator.prototype, 'hardwareConcurrency', 8)
  def(Navigator.prototype, 'deviceMemory', 8)
  def(Navigator.prototype, 'maxTouchPoints', 0)
  // A normal Chrome has its PDF viewer plugins.
  try {
    const names = ['PDF Viewer', 'Chrome PDF Viewer', 'Chromium PDF Viewer', 'Microsoft Edge PDF Viewer', 'WebKit built-in PDF']
    const plugins = names.map((name) => ({ name, filename: 'internal-pdf-viewer', description: 'Portable Document Format', length: 1 }))
    Object.setPrototypeOf(plugins, PluginArray.prototype)
    def(Navigator.prototype, 'plugins', plugins)
    const mimes = [{ type: 'application/pdf', suffixes: 'pdf', description: 'Portable Document Format' }]
    Object.setPrototypeOf(mimes, MimeTypeArray.prototype)
    def(Navigator.prototype, 'mimeTypes', mimes)
  } catch {}
  // Client hints read by scripts (no "HeadlessChrome" brand).
  try {
    const brands = [{ brand: 'Google Chrome', version: '${major}' }, { brand: 'Chromium', version: '${major}' }, { brand: 'Not_A Brand', version: '24' }]
    const data = {
      brands, mobile: false, platform: 'Windows',
      getHighEntropyValues: async () => ({ brands, mobile: false, platform: 'Windows', platformVersion: '15.0.0', architecture: 'x86', bitness: '64', model: '', uaFullVersion: '${major}.0.0.0', fullVersionList: brands.map((b) => ({ brand: b.brand, version: b.version + '.0.0.0' })) }),
      toJSON() { return { brands, mobile: false, platform: 'Windows' } },
    }
    def(Navigator.prototype, 'userAgentData', data)
  } catch {}
  if (!window.chrome) { try { window.chrome = { runtime: {}, app: { isInstalled: false }, csi: () => ({}), loadTimes: () => ({}) } } catch {} }
  // Notification permission answers like a normal browser.
  try {
    const query = navigator.permissions && navigator.permissions.query.bind(navigator.permissions)
    if (query) navigator.permissions.query = (p) => p && p.name === 'notifications' ? Promise.resolve({ state: Notification.permission, onchange: null }) : query(p)
  } catch {}
  // A real graphics card instead of the software renderer.
  try {
    for (const proto of [WebGLRenderingContext.prototype, typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext.prototype : null]) {
      if (!proto) continue
      const get = proto.getParameter
      proto.getParameter = function (p) {
        if (p === 37445) return 'Google Inc. (Intel)'
        if (p === 37446) return 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'
        return get.call(this, p)
      }
    }
  } catch {}
  // Real window sizes (headless reports 0 for the outer frame).
  try {
    if (!window.outerWidth) def(window, 'outerWidth', window.innerWidth)
    if (!window.outerHeight) def(window, 'outerHeight', window.innerHeight + 85)
  } catch {}
})()`;

/** Adds the in-page part of the identity to a context (call right after newContext). */
export async function applyChromeIdentity(context: BrowserContext, browser: Browser): Promise<void> {
  await context.addInitScript(HIDE_AUTOMATION_JS(majorOf(browser)));
}

/** A new context with the full Chrome identity. `extra` options win over the identity's. */
export async function newChromeContext(browser: Browser, extra: BrowserContextOptions = {}): Promise<BrowserContext> {
  const context = await browser.newContext({ ...chromeContextOptions(browser), ...extra });
  await applyChromeIdentity(context, browser);
  await guardContext(context); // SSRF: no private / internal addresses
  return context;
}
