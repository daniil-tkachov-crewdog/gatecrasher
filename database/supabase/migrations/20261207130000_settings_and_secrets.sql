-- Per-user settings (one row per section, replaces Job Spammer's local JSON files) and encrypted secrets.
-- Secrets (AI API key, email app password, website account password) are AES-encrypted by the server with ENCRYPTION_KEY;
-- the table has RLS on and no policies, so only the server (secret key) can read or write it.

begin;

-- ---------- user_settings ----------
-- section examples: dashboard, entry_data, candidate_data, form_fields, text_settings, ai_options,
--                   pdf_cv, filter, job_source, create_account, ai_connector, email_connector
create table public.user_settings (
  user_id    uuid not null references public.users (id) on delete cascade,
  section    text not null check (section ~ '^[a-z][a-z0-9_]{0,63}$'),
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, section)
);

create trigger user_settings_set_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

create policy "user_settings: own rows" on public.user_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------- user_secrets (server only) ----------
create table public.user_secrets (
  user_id    uuid not null references public.users (id) on delete cascade,
  kind       text not null check (kind in ('ai_api_key', 'email_password', 'site_password')),
  ciphertext text not null,                    -- base64(iv | auth tag | data), AES-256-GCM
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

create trigger user_secrets_set_updated_at before update on public.user_secrets
  for each row execute function public.set_updated_at();

alter table public.user_secrets enable row level security;
-- No policies on purpose: anon / authenticated get nothing; the service role bypasses RLS.
revoke all on public.user_secrets from anon, authenticated;

commit;
