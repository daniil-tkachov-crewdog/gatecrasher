-- Stripe billing: the Pro subscription. users.plan stays the one switch the app reads ('pro' = unlimited); the
-- server sets it from Stripe's webhooks. Written by the server (service role) only.
begin;

alter table public.users
  add column stripe_customer_id               text unique,
  add column stripe_subscription_id           text,
  add column subscription_status              text,
  add column subscription_current_period_end  timestamptz,
  add column subscription_cancel_at_period_end boolean not null default false;

commit;
