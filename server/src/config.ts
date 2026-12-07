import { fileURLToPath } from 'node:url';

export const config = {
  host: process.env.HOST ?? '0.0.0.0',
  port: Number(process.env.PORT ?? 3000),
  /** Built web app (web/dist). */
  webDist: process.env.WEB_DIST ?? fileURLToPath(new URL('../../web/dist', import.meta.url)),
  logLevel: process.env.LOG_LEVEL ?? 'info',
};
