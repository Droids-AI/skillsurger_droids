-- AI agent: the user's choice to "Sign in with Google" on job sites that offer it.
-- The user signs in to Google themselves in the live browser; the session lives in their Anchor profile.
begin;
alter table public.skillsurger_agent_consent add column if not exists google_signin_at timestamptz;

insert into supabase_migrations.schema_migrations(version, name)
values ('20261204000000', 'agent_google_signin') on conflict do nothing;
commit;
