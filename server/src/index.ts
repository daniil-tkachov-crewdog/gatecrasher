import { buildApp } from './app.js';
import { config } from './config.js';
import { endRunsForShutdown } from './lib/workflow.js';

/** Most time spent ending the runs before the process exits (Render kills it 30 s after SIGTERM). */
const END_RUNS_MS = 15_000;

const app = await buildApp();

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    app.log.info({ signal }, 'shutting down');
    // Runs live in this process: end them as failed (log line, report, run row) so nothing is left "running".
    const ended = Promise.race([endRunsForShutdown(app.supabase ?? undefined), new Promise<number>((r) => setTimeout(() => r(-1), END_RUNS_MS))]);
    void ended
      .then((n) => n && app.log.warn({ runs: n }, 'workflow runs ended by the shutdown'))
      .then(() => app.close())
      .then(() => process.exit(0), () => process.exit(1));
  });
}

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
