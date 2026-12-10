begin;

-- Job boards as a third "Where to look" type in the Database tab, and clean-up of per-user settings sections that
-- became admin settings (Admin → Workflow) or were removed (Scripted search, per-user AI connector).

alter table public.company_sources drop constraint if exists company_sources_type_check;
alter table public.company_sources add constraint company_sources_type_check check (type in ('companies', 'agencies', 'boards'));

delete from public.user_settings
where section in ('filter', 'ai_connector', 'text_settings', 'ai_options', 'entry_data', 'candidate_data', 'form_fields');

delete from public.user_secrets where kind = 'ai_api_key';

commit;
