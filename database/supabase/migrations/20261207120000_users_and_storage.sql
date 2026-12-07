-- Users + storage sections (CVs, reports, website accounts, logs).
-- Files (PDFs, report files) live in private Storage buckets; tables hold metadata + the object path.

begin;

-- ---------- helpers ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create type public.workflow_step as enum ('job_search', 'cv', 'application');
create type public.log_level     as enum ('debug', 'info', 'warn', 'error');
create type public.cv_kind       as enum ('base', 'tailored');

-- ---------- users ----------
create table public.users (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null default '',
  email        text not null unique,
  phone        text,
  location     text,
  nationality  text,
  linkedin_url text,
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger users_set_updated_at before update on public.users
  for each row execute function public.set_updated_at();

-- Create the profile row on sign-up and keep the email in sync with auth.
create or replace function public.handle_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.users (id, email, full_name)
    values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  elsif new.email is distinct from old.email then
    update public.users set email = new.email where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_auth_user();
create trigger on_auth_user_email_updated after update of email on auth.users
  for each row execute function public.handle_auth_user();

-- ---------- cvs ----------
create table public.cvs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.users (id) on delete cascade,
  kind            public.cv_kind not null default 'tailored',
  title           text not null,
  company_name    text,
  job_title       text,
  job_url         text,
  storage_path    text not null unique,          -- object path in bucket 'cvs'
  file_size_bytes integer check (file_size_bytes >= 0),
  expires_at      timestamptz,                   -- retention ("Keep CVs for")
  created_at      timestamptz not null default now()
);
create index cvs_user_created_idx on public.cvs (user_id, created_at desc);

-- ---------- reports ----------
create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  run_id       uuid,                             -- FK added once workflow_runs exists
  title        text not null,
  summary      jsonb not null default '{}'::jsonb,
  storage_path text unique,                      -- object path in bucket 'reports'
  started_at   timestamptz,
  finished_at  timestamptz,
  created_at   timestamptz not null default now(),
  check (finished_at is null or started_at is null or finished_at >= started_at)
);
create index reports_user_created_idx on public.reports (user_id, created_at desc);

-- ---------- website_accounts ----------
create table public.website_accounts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.users (id) on delete cascade,
  website_domain     text not null,
  login_url          text,
  login_email        text not null,
  username           text,
  password_secret_id uuid,                       -- id in vault.secrets; never store plaintext
  created_at         timestamptz not null default now(),
  last_used_at       timestamptz,
  unique (user_id, website_domain, login_email)
);

-- ---------- logs ----------
create table public.logs (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.users (id) on delete cascade,
  run_id     uuid,
  step       public.workflow_step,
  level      public.log_level not null default 'info',
  message    text not null,
  context    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index logs_user_created_idx on public.logs (user_id, created_at desc);
create index logs_run_idx on public.logs (run_id) where run_id is not null;

-- ---------- row level security ----------
alter table public.users            enable row level security;
alter table public.cvs              enable row level security;
alter table public.reports          enable row level security;
alter table public.website_accounts enable row level security;
alter table public.logs             enable row level security;

revoke all on public.users, public.cvs, public.reports, public.website_accounts, public.logs from anon;

create policy users_select_own on public.users for select to authenticated using ((select auth.uid()) = id);
create policy users_update_own on public.users for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy cvs_own on public.cvs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy reports_own on public.reports for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy website_accounts_own on public.website_accounts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Logs are written by the server (service role bypasses RLS); users can read and clear their own.
create policy logs_select_own on public.logs for select to authenticated using ((select auth.uid()) = user_id);
create policy logs_delete_own on public.logs for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- storage buckets (private, one folder per user: <user_id>/<file>) ----------
insert into storage.buckets (id, name, public)
values ('cvs', 'cvs', false), ('reports', 'reports', false)
on conflict (id) do nothing;

create policy storage_own_select on storage.objects for select to authenticated
  using (bucket_id in ('cvs', 'reports') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy storage_own_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('cvs', 'reports') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy storage_own_delete on storage.objects for delete to authenticated
  using (bucket_id in ('cvs', 'reports') and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
