-- Dashboard workflow (ported from Job Spammer core/workflow/workflowController.ts + core/jobs/jobStore.ts):
-- one row per workflow run (one Dashboard job title), the job adverts found by the Job Search stage, and the
-- link from each saved report to its run.

begin;

create table public.workflow_runs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  job_title    text not null,
  criteria     jsonb not null default '{}'::jsonb,
  status       text not null default 'running' check (status in ('running', 'completed', 'failed', 'stopped')),
  summary      text,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index workflow_runs_user_started_idx on public.workflow_runs (user_id, started_at desc);

create table public.job_adverts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id) on delete cascade,
  run_id     uuid references public.workflow_runs (id) on delete set null,
  url        text not null,
  company    text not null default '',
  title      text not null default '',
  location   text not null default '',
  found_at   timestamptz not null default now(),
  unique (user_id, url)
);

alter table public.reports
  add constraint reports_run_id_fkey foreign key (run_id) references public.workflow_runs (id) on delete set null;

alter table public.workflow_runs enable row level security;
alter table public.job_adverts   enable row level security;
revoke all on public.workflow_runs, public.job_adverts from anon;

-- Written by the server (service role); users can read their own.
create policy workflow_runs_select_own on public.workflow_runs for select to authenticated using ((select auth.uid()) = user_id);
create policy job_adverts_select_own on public.job_adverts for select to authenticated using ((select auth.uid()) = user_id);

commit;
