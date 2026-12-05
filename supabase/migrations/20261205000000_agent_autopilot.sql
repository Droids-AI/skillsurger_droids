-- AI agent autopilot: apply to many approved jobs in the background, a few browsers at a time,
-- with the user answering questions and reviewing submits in a chat on the website.
--  * runs can wait in a 'queued' state and several can be live at once (one per application);
--  * answers the user gives to form questions (notice period, salary...) are remembered and reused;
--  * "Connect Google once": a one-off browser where the user signs in to Google themselves, kept in
--    their browser profile so job sites can use "Sign in with Google" without asking again.
begin;

alter table public.skillsurger_agent_runs drop constraint if exists skillsurger_agent_runs_status_check;
alter table public.skillsurger_agent_runs add constraint skillsurger_agent_runs_status_check check (status in
  ('queued','starting','working','waiting_user','ready_to_submit','check_needed','submitted','stopped','failed'));
alter table public.skillsurger_agent_runs add column if not exists batch boolean not null default false;

-- Several live runs per user now; still one per application.
drop index if exists public.skillsurger_agent_runs_one_live_user;
drop index if exists public.skillsurger_agent_runs_one_live_action;
create unique index if not exists skillsurger_agent_runs_one_live_action on public.skillsurger_agent_runs (action_id)
  where status in ('queued','starting','working','waiting_user','ready_to_submit','check_needed');
create index if not exists skillsurger_agent_runs_user_status on public.skillsurger_agent_runs (user_id, status, created_at);

-- Remembered answers to application questions, reused on later forms.
create table if not exists public.skillsurger_agent_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_key text not null check (question_key ~ '^[a-z0-9 ]{1,120}$'),
  question text not null check (length(question) between 1 and 300),
  answer text not null check (length(answer) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz,
  unique (user_id, question_key)
);
alter table public.skillsurger_agent_answers enable row level security;
revoke all on public.skillsurger_agent_answers from anon, authenticated;

-- Google connect browser (open while the user signs in) and when it last succeeded.
alter table public.skillsurger_agent_consent add column if not exists google_session_id text;
alter table public.skillsurger_agent_consent add column if not exists google_connected_at timestamptz;

insert into supabase_migrations.schema_migrations(version, name)
values ('20261205000000', 'agent_autopilot') on conflict do nothing;
commit;
