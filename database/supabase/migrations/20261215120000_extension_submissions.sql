-- Gatecrasher is now the form-filling extension only: Free = a monthly number of submitted applications
-- (Admin → Extension), Pro = unlimited. One row per application the user submitted after an extension fill.
begin;

create table public.extension_submissions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  url         text not null default '',
  created_at  timestamptz not null default now()
);

create index extension_submissions_user_month on public.extension_submissions (user_id, created_at desc);

alter table public.extension_submissions enable row level security;
revoke all on public.extension_submissions from anon;

-- Written by the server (service role); users can read their own.
create policy extension_submissions_select_own on public.extension_submissions for select to authenticated using ((select auth.uid()) = user_id);

-- Hide the old job-search pages (and block their API routes); Admin → UI can show them again.
insert into public.admin_settings (key, value, updated_at)
select 'ui:page:' || p, '{"hidden": true}'::jsonb, now()
from unnest(array['dashboard', 'logs', 'browser', 'cv', 'database', 'applications', 'email', 'storage']) as p
on conflict (key) do update set value = public.admin_settings.value || '{"hidden": true}'::jsonb, updated_at = now();

-- Drop saved Home / Pricing / Header & footer edits so the new extension-only defaults show.
delete from public.admin_settings where key in ('ui:page:home', 'ui:page:pricing', 'ui:page:layout');

commit;
