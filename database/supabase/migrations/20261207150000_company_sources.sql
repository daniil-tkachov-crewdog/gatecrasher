-- Database tab (ported from Job Spammer core/database/sourceDb.ts): hand-picked company / agency websites and every
-- link scraped from their career pages. Job search uses only these companies' own websites.

begin;

create table public.company_sources (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users (id) on delete cascade,
  type           text not null check (type in ('companies', 'agencies')),
  name           text not null,
  domain         text not null,
  careers_url    text not null,
  jobs           text[] not null default '{}',
  frozen         boolean not null default false,
  last_synced_at timestamptz,
  last_error     text,
  created_at     timestamptz not null default now()
);

create index company_sources_user_idx on public.company_sources (user_id, created_at);

alter table public.company_sources enable row level security;
revoke all on public.company_sources from anon;

create policy company_sources_own on public.company_sources for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

commit;
