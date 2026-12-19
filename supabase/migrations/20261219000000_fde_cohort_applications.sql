-- Applications from /fde-cohort. Written only by the register-cohort-application
-- edge function; browsers can neither insert nor read rows.
create table public.fde_cohort_applications (
  id uuid primary key default gen_random_uuid(),
  -- One per form session, so a retried submit never creates a second row.
  request_id uuid not null unique,
  cohort text not null default '2027-01-09',
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) <= 254),
  role_and_experience text not null check (length(role_and_experience) between 1 and 300),
  code_url text not null check (length(code_url) <= 500),
  production_incident text not null check (length(production_incident) between 1 and 3000),
  attribution jsonb not null default '{}'::jsonb,
  confirmation_status text not null default 'pending' check (confirmation_status in ('pending','sending','accepted','failed','unknown','unconfigured')),
  notification_status text not null default 'pending' check (notification_status in ('pending','sending','accepted','failed','unknown','unconfigured')),
  created_at timestamptz not null default now()
);
create index fde_cohort_applications_created_at on public.fde_cohort_applications (created_at desc);

alter table public.fde_cohort_applications enable row level security;
revoke all on public.fde_cohort_applications from public, anon, authenticated;
grant all on public.fde_cohort_applications to service_role;
