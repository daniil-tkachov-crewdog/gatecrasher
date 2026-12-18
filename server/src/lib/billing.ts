// Stripe billing: the Pro subscription. Stripe is the source of truth; syncSubscription copies a subscription's state
// onto users (plan, status, period end, pause) and is called from the webhook and after account actions.
import Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config.js';
import { HttpError } from './store.js';

let client: Stripe | null = null;

/** The Stripe client; 503 while STRIPE_SECRET_KEY is not set. */
export function stripe(): Stripe {
  if (!config.stripeSecretKey) throw new HttpError(503, 'Payments are not set up yet');
  client ??= new Stripe(config.stripeSecretKey);
  return client;
}

export const billingEnabled = () => Boolean(config.stripeSecretKey);

let proPriceId: string | null = null;

/** The Pro price, found by its lookup key (Stripe → Product catalog → price → Lookup key). */
export async function proPrice(): Promise<string> {
  if (proPriceId) return proPriceId;
  const { data } = await stripe().prices.list({ lookup_keys: [config.stripeProLookupKey], active: true, limit: 1 });
  const id = data[0]?.id;
  if (!id) throw new HttpError(503, `No active Stripe price with the lookup key "${config.stripeProLookupKey}"`);
  proPriceId = id;
  return id;
}

/** The user's Stripe customer, created (and saved) on first use. */
export async function customerFor(db: SupabaseClient, user: { id: string; email: string }): Promise<string> {
  const { data, error } = await db.from('users').select('stripe_customer_id, full_name').eq('id', user.id).single();
  if (error) throw error;
  if (data.stripe_customer_id) return data.stripe_customer_id as string;
  const customer = await stripe().customers.create({
    email: user.email,
    ...(data.full_name ? { name: data.full_name as string } : {}),
    metadata: { user_id: user.id },
  });
  const { error: upError } = await db.from('users').update({ stripe_customer_id: customer.id }).eq('id', user.id);
  if (upError) throw upError;
  return customer.id;
}

/** Statuses that keep Pro on (past_due: Stripe is still retrying the card). */
const PRO_STATUSES = new Set<Stripe.Subscription.Status>(['active', 'trialing', 'past_due']);
const iso = (unix: number | null | undefined) => (unix ? new Date(unix * 1000).toISOString() : null);

/** Copies a subscription onto its user. Ignores an old subscription once the user has a newer one. */
export async function syncSubscription(db: SupabaseClient, sub: Stripe.Subscription): Promise<void> {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  let userId = sub.metadata.user_id || null;
  if (!userId) {
    const { data } = await db.from('users').select('id').eq('stripe_customer_id', customerId).maybeSingle();
    userId = (data?.id as string | undefined) ?? null;
  }
  if (!userId) return; // not one of ours, or the account was deleted

  const { data: user, error } = await db.from('users').select('stripe_subscription_id').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!user) return; // the account was deleted
  const current = user.stripe_subscription_id as string | null;
  const isPro = PRO_STATUSES.has(sub.status);
  if (current && current !== sub.id && !isPro) return; // an older subscription ending must not cancel the newer one

  const resumesAt = sub.pause_collection?.resumes_at;
  const { error: upError } = await db
    .from('users')
    .update({
      plan: isPro ? 'pro' : 'free',
      stripe_customer_id: customerId,
      stripe_subscription_id: isPro ? sub.id : null,
      subscription_status: sub.status,
      subscription_current_period_end: iso(sub.items.data[0]?.current_period_end),
      subscription_cancel_at_period_end: sub.cancel_at_period_end,
      subscription_paused_until: isPro && resumesAt && resumesAt * 1000 > Date.now() ? iso(resumesAt) : null,
    })
    .eq('id', userId);
  if (upError) throw upError;
}

/** The URL the site is served at, for Stripe's return links. */
/** The site's address for links we hand out: PUBLIC_URL, never the request's Host header (which a caller controls).
 *  Only local development, with PUBLIC_URL empty, falls back to the request. */
export function siteOrigin(req: { protocol: string; host: string }): string {
  if (config.publicUrl) return config.publicUrl;
  if (process.env.NODE_ENV === 'production' || process.env.RENDER) throw new HttpError(503, 'PUBLIC_URL is not set on the server');
  return `${req.protocol}://${req.host}`;
}
