-- Account page: plan + token placeholders (no payment provider yet), subscription pause (1 month),
-- and per-run application counters for the Account statistics block.

begin;

-- ---------- plan / tokens (placeholders until billing is wired up) ----------
alter table public.users
  add column plan                text not null default 'free' check (plan in ('free', 'pro', 'custom')),
  add column tokens              integer not null default 3 check (tokens >= 0),
  add column subscription_paused_until timestamptz;  -- pause is active while this is in the future (1 month max)

-- Users may edit their own profile fields only; plan, tokens and pause are written by the server (service role).
revoke update on public.users from authenticated;
grant update (full_name, phone, location, nationality, linkedin_url, avatar_url) on public.users to authenticated;

-- ---------- application counters per workflow run ----------
alter table public.workflow_runs
  add column applications_submitted    integer not null default 0 check (applications_submitted >= 0),
  add column applications_unsuccessful integer not null default 0 check (applications_unsuccessful >= 0);

commit;
