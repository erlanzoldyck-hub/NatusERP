-- Guided Tour progress for each authenticated user and menu.
-- Existing onboarding_progress RLS remains in force (user_id = auth.uid()).
alter table public.onboarding_progress
  add column if not exists status text not null default 'not_started'
    check (status in ('not_started','in_progress','skipped','completed')),
  add column if not exists current_step integer not null default 0
    check (current_step >= 0),
  add column if not exists updated_at timestamptz not null default now();

alter table public.onboarding_progress
  alter column completed_at drop not null,
  alter column completed_at drop default;

create index if not exists onboarding_progress_user_status_idx
  on public.onboarding_progress (user_id, status);
