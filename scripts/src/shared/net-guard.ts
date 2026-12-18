// SSRF guard: user-supplied addresses (Browser tab, career pages, IMAP server) may only reach the public internet,
// never the server itself, its private network or cloud metadata (169.254.169.254).
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import type { BrowserContext } from 'playwright-core';

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['2001:db8::', 32],
] as const) blocked.addSubnet(net, bits, 'ipv6');

/** True for loopback, private, link-local, CGNAT, multicast, reserved and documentation addresses. */
export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return blocked.check(ip, 'ipv4');
  if (v !== 6) return true;
  const lower = ip.toLowerCase();
  // IPv4-mapped / -compatible IPv6 (::ffff:127.0.0.1, ::ffff:7f00:1) → check the IPv4 inside.
  const mapped = /^::(?:ffff:)?(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(lower);
  if (mapped && lower !== '::' && lower !== '::1') {
    const v4 = mapped[1] ?? [mapped[2]!, mapped[3]!].flatMap((h) => { const n = parseInt(h, 16); return [n >> 8, n & 255]; }).join('.');
    return blocked.check(v4, 'ipv4');
  }
  return blocked.check(lower, 'ipv6');
}

export class BlockedAddressError extends Error {
  constructor(host: string) {
    super(`This address is not allowed: ${host}`);
  }
}

const CACHE_MS = 60_000;
const cache = new Map<string, { ok: boolean; at: number }>();

/** Throws unless every address the host resolves to is public. */
export async function assertPublicHost(host: string): Promise<void> {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!h) throw new BlockedAddressError(host);
  const hit = cache.get(h);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    if (!hit.ok) throw new BlockedAddressError(host);
    return;
  }
  const addrs = isIP(h) ? [h] : (await lookup(h, { all: true, verbatim: true })).map((a) => a.address);
  const ok = addrs.length > 0 && addrs.every((a) => !isPrivateIp(a));
  cache.set(h, { ok, at: Date.now() });
  if (cache.size > 2_000) cache.delete(cache.keys().next().value!);
  if (!ok) throw new BlockedAddressError(host);
}

/** Throws unless the URL is http(s) and points at a public host. */
export async function assertPublicUrl(url: string): Promise<void> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error('Invalid address');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Only http(s) addresses can be opened');
  await assertPublicHost(u.hostname);
}

const MAX_REDIRECTS = 10;

/** fetch() that only reaches public hosts, checked again on every redirect. */
export async function safeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let current = url;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    await assertPublicUrl(current);
    const res = await fetch(current, { ...init, redirect: 'manual' });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!location) {
      if (current !== url) Object.defineProperty(res, 'url', { value: current });
      return res;
    }
    void res.body?.cancel();
    current = new URL(location, current).toString();
  }
  throw new Error('Too many redirects');
}

/** Blocks every request of a browser context (pages, frames, redirects, popups) to non-public hosts. */
export async function guardContext(context: BrowserContext): Promise<void> {
  await context.route('**/*', async (route) => {
    try {
      await assertPublicUrl(route.request().url());
    } catch {
      return route.abort('blockedbyclient');
    }
    return route.fallback();
  });
}
