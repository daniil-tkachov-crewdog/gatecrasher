-- Logs tab: new and updated log lines reach the browser live through Supabase Realtime (RLS: own rows only).
-- Also an index for "older page" queries by id.

begin;

alter publication supabase_realtime add table public.logs;

create index logs_user_id_idx on public.logs (user_id, id desc);

commit;
