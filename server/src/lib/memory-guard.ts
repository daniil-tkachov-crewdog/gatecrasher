// Keeps the server under its container memory limit (Render kills the whole server when it is crossed, ending every
// run). Every few seconds it reads the container's memory use (cgroup v2 or v1, without the reclaimable file cache):
// - above SOFT: the shared Chromium is closed and restarted on next use (frees most memory; tab cookies are kept), and
//   each running workflow gets a log line;
// - still above HARD after that: the running workflows are stopped with an error instead of the server crashing.
// MEMORY_LIMIT_MB overrides the limit read from the container.
// It also watches Node's own heap (--max-old-space-size): above HEAP_HARD the running workflows are stopped with an
// error, since a full heap aborts the whole process and restarting the browser does not free it.
import { readFile } from 'node:fs/promises';
import { getHeapStatistics } from 'node:v8';
import type { FastifyBaseLogger } from 'fastify';
import type { SupabaseClient } from '@supabase/supabase-js';
import { recycleBrowser } from './browser-tab.js';
import { activeRunUsers, logToRun, workflow } from './workflow.js';

const CHECK_MS = 2_000;
const SOFT = 0.75;
const HARD = 0.9;
const HEAP_HARD = 0.85;
/** Time for a restarted browser to free its memory before the next restart / stop. */
const COOLDOWN_MS = 20_000;
const MB = 1024 * 1024;

async function num(path: string): Promise<number | null> {
  try {
    const n = Number((await readFile(path, 'utf8')).trim());
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

async function statOf(path: string, key: string): Promise<number> {
  try {
    const line = (await readFile(path, 'utf8')).split('\n').find((l) => l.startsWith(`${key} `));
    return Number(line?.split(' ')[1]) || 0;
  } catch {
    return 0;
  }
}

/** Container memory in use (without inactive file cache) and its limit, in bytes; null when unknown. */
export async function containerMemory(): Promise<{ used: number; limit: number } | null> {
  const v2 = '/sys/fs/cgroup/';
  const v1 = '/sys/fs/cgroup/memory/';
  let used = await num(`${v2}memory.current`);
  let limit: number | null = null;
  if (used !== null) {
    limit = await num(`${v2}memory.max`); // "max" (no limit) → null
    used -= await statOf(`${v2}memory.stat`, 'inactive_file');
  } else {
    used = await num(`${v1}memory.usage_in_bytes`);
    if (used === null) return null;
    limit = await num(`${v1}memory.limit_in_bytes`);
    used -= await statOf(`${v1}memory.stat`, 'total_inactive_file');
  }
  const env = Number(process.env.MEMORY_LIMIT_MB);
  if (env > 0) limit = env * MB;
  if (!limit || limit > 2 ** 50) return null;
  return { used: Math.max(0, used), limit };
}

export function startMemoryGuard(db: SupabaseClient | undefined, log: FastifyBaseLogger): void {
  let busy = false;
  let lastRecycle = 0;
  let heapStopAt = 0;
  const tick = async (): Promise<void> => {
    const h = getHeapStatistics();
    if (h.used_heap_size / h.heap_size_limit >= HEAP_HARD && Date.now() - heapStopAt > COOLDOWN_MS) {
      heapStopAt = Date.now();
      const usage = `${Math.round(h.used_heap_size / MB)} of ${Math.round(h.heap_size_limit / MB)} MB (server heap)`;
      const users = activeRunUsers();
      log.error({ usage, runs: users.length }, 'server heap nearly full: stopping workflows');
      for (const u of users) {
        if (db) {
          await logToRun(db, u, 'error', 'Workflow stopped: the server ran out of memory', `Memory in use: ${usage}. Press Start on the Dashboard to run it again.`).catch(() => undefined);
          await workflow.stop(db, u).catch(() => undefined);
        }
      }
      return;
    }
    const m = await containerMemory();
    if (!m) return;
    const ratio = m.used / m.limit;
    if (ratio < SOFT || Date.now() - lastRecycle < COOLDOWN_MS && ratio < HARD) return;
    const usage = `${Math.round(m.used / MB)} of ${Math.round(m.limit / MB)} MB`;
    const users = activeRunUsers();

    if (ratio >= HARD && lastRecycle && Date.now() - lastRecycle < COOLDOWN_MS * 3) {
      // The browser was just restarted and memory is still too high: stop the runs rather than let the server die.
      log.error({ usage, runs: users.length }, 'memory still too high after a browser restart: stopping workflows');
      for (const u of users) {
        if (db) {
          await logToRun(db, u, 'error', 'Workflow stopped: the server ran out of memory', `Memory in use: ${usage}. Press Start on the Dashboard to run it again.`).catch(() => undefined);
          await workflow.stop(db, u).catch(() => undefined);
        }
      }
      lastRecycle = Date.now();
      await recycleBrowser();
      return;
    }

    log.warn({ usage }, 'memory high: restarting the browser');
    lastRecycle = Date.now();
    await recycleBrowser();
    if (db) for (const u of users) await logToRun(db, u, 'system', 'Memory high: browser restarted to free memory', `Memory in use: ${usage}. The page open at that moment may fail once; the run goes on.`).catch(() => undefined);
  };
  setInterval(() => {
    if (busy) return;
    busy = true;
    tick().catch((err: unknown) => log.error({ err }, 'memory guard failed')).finally(() => (busy = false));
  }, CHECK_MS).unref();
}
