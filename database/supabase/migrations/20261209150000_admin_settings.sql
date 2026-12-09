-- Admin panel: global workflow step settings and saved script edits, written only by the server (service role).
-- key examples: 'step:entry:settings', 'step:entry:script'.

begin;

create table if not exists public.admin_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_settings enable row level security;
-- No policies: browsers (anon / authenticated) cannot read or write it; the service role bypasses RLS.
revoke all on public.admin_settings from anon, authenticated;

commit;
