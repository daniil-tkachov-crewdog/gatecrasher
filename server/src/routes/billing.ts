// /api/billing — Stripe: Checkout for the Pro subscription, the customer portal (cancel, change card, invoices) and
// the webhook that turns Pro on and off. Card details never reach this server.
import type { FastifyPluginAsync } from 'fastify';
import type Stripe from 'stripe';
import { config } from '../config.js';
import { HttpError, userStore } from '../lib/store.js';
import { customerFor, proPrice, siteOrigin, stripe, syncSubscription } from '../lib/billing.js';

/** Webhook: its own plugin, because Stripe's signature is checked against the raw body. */
const webhookRoutes: FastifyPluginAsync = async (app) => {
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

  app.post('/webhook', async (req, reply) => {
    if (!config.stripeWebhookSecret) throw new HttpError(503, 'STRIPE_WEBHOOK_SECRET is not set');
    const signature = req.headers['stripe-signature'];
    let event: Stripe.Event;
    try {
      event = stripe().webhooks.constructEvent(req.body as Buffer, String(signature ?? ''), config.stripeWebhookSecret);
    } catch (err) {
      req.log.warn({ err }, 'Stripe webhook: bad signature');
      return reply.code(400).send({ error: 'Invalid signature' });
    }

    const db = app.supabase!;
    const syncById = async (id: string | null | undefined) => {
      if (id) await syncSubscription(db, await stripe().subscriptions.retrieve(id));
    };
    const idOf = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id);

    switch (event.type) {
      case 'checkout.session.completed':
        if (event.data.object.mode === 'subscription') await syncById(idOf(event.data.object.subscription));
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await syncSubscription(db, event.data.object);
        break;
      case 'invoice.paid':
        await syncById(idOf(event.data.object.parent?.subscription_details?.subscription));
        break;
      default:
        break;
    }
    return { received: true };
  });
};

export const billingRoutes: FastifyPluginAsync = async (app) => {
  await app.register(webhookRoutes);

  /** Starts Stripe Checkout for Pro; the browser goes to the returned URL. */
  app.post('/checkout', { preHandler: app.requireAuth }, async (req) => {
    const db = app.supabase!;
    const user = req.user!;
    const { data, error } = await db.from('users').select('plan, stripe_subscription_id').eq('id', user.id).single();
    if (error) throw error;
    if (data.plan === 'pro' && data.stripe_subscription_id) throw new HttpError(409, 'You are already on Pro');

    const origin = siteOrigin(req);
    const session = await stripe().checkout.sessions.create({
      mode: 'subscription',
      customer: await customerFor(db, user),
      line_items: [{ price: await proPrice(), quantity: 1 }],
      client_reference_id: user.id,
      subscription_data: { metadata: { user_id: user.id } },
      allow_promotion_codes: true,
      success_url: `${origin}/app/account?checkout=success`,
      cancel_url: `${origin}/pricing`,
    });
    if (!session.url) throw new HttpError(502, 'Stripe did not return a checkout page');
    await userStore(db, user.id).log('Billing: checkout started');
    return { url: session.url };
  });

  /** Stripe's customer portal: cancel, change card, invoices. */
  app.post('/portal', { preHandler: app.requireAuth }, async (req) => {
    const { data, error } = await app.supabase!.from('users').select('stripe_customer_id').eq('id', req.user!.id).single();
    if (error) throw error;
    if (!data.stripe_customer_id) throw new HttpError(400, 'You have no subscription to manage');
    const session = await stripe().billingPortal.sessions.create({
      customer: data.stripe_customer_id as string,
      return_url: `${siteOrigin(req)}/app/account`,
    });
    return { url: session.url };
  });
};
