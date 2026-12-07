-- Account → Storage fields from Job Spammer: the job description a CV was made for (shown on hover) and the last
-- step the "Create an account" workflow step did on a website.

begin;

alter table public.cvs
  add column job_description text not null default '';

alter table public.website_accounts
  add column last_status text not null default 'created'
    check (last_status in ('created', 'password_reset', 'logged_in'));

commit;
