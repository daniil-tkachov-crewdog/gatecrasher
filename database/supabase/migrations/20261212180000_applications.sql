-- Successful applications, one row per user + job advert URL. A run skips adverts the user already applied to.
begin;

create table public.applications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  url         text not null,
  company     text not null default '',
  title       text not null default '',
  evidence    text not null default '',
  applied_at  timestamptz not null default now(),
  unique (user_id, url)
);

alter table public.applications enable row level security;
revoke all on public.applications from anon;

-- Written by the server (service role); users can read their own.
create policy applications_select_own on public.applications for select to authenticated using ((select auth.uid()) = user_id);

commit;
