import { fileURLToPath } from 'node:url';

export const config = {
  host: process.env.HOST ?? '0.0.0.0',
  port: Number(process.env.PORT ?? 3000),
  /** Built web app (web/dist). */
  webDist: process.env.WEB_DIST ?? fileURLToPath(new URL('../../web/dist', import.meta.url)),
  /** Built Chrome extension (extension/dist), zipped by GET /api/extension/download. */
  extensionDist: process.env.EXTENSION_DIST ?? fileURLToPath(new URL('../../extension/dist', import.meta.url)),
  /** The site's public address (https://example.com), used for Stripe return links and the extension's site.json.
   *  Required in production; locally the request's own address is used while it is empty. */
  publicUrl: (process.env.PUBLIC_URL ?? '').trim().replace(/\/+$/, ''),
  logLevel: process.env.LOG_LEVEL ?? 'info',
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  /** Server-only. Never sent to the browser. */
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? '',
  /** 32 bytes, base64. Encrypts user secrets at rest. Server-only. */
  encryptionKey: process.env.ENCRYPTION_KEY ?? '',
  /** The one admin account for /admin. Server-only. Admin login is off while either is empty. */
  adminUsername: process.env.ADMIN_USERNAME ?? '',
  adminPassword: process.env.ADMIN_PASSWORD ?? '',
  /** OpenAI key every workflow AI call uses (models are chosen in Admin → Settings). Server-only. */
  aiApiKey: process.env.AI_API_KEY ?? '',
  /** Google Gemini key for AI calls set to a Gemini model. Server-only. */
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  /** Stripe secret key (sk_test_… / sk_live_…). Payments are off while empty. Server-only. */
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? '',
  /** Signing secret of the Stripe webhook endpoint (whsec_…). Server-only. */
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
  /** Lookup key of the Pro monthly price in Stripe. */
  stripeProLookupKey: process.env.STRIPE_PRO_LOOKUP_KEY ?? 'pro_monthly',
};
