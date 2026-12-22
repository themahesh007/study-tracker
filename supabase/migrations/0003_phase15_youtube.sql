-- Phase 1.5 Migration: YouTube import & in-site player support
-- Adds duration_seconds and last_position_seconds to lessons,
-- and import_usage for per-user daily import rate limiting.
-- Does NOT modify previous migrations.

alter table public.lessons
  add column if not exists duration_seconds int null
    check (duration_seconds is null or duration_seconds >= 0),
  add column if not exists last_position_seconds int not null default 0
    check (last_position_seconds >= 0);

-- Per-user daily import quota tracking (rate limiting YouTube API calls)
create table if not exists public.import_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  count int not null default 0 check (count >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create index if not exists idx_import_usage_user_id on public.import_usage(user_id);

-- Row Level Security: user can only read/write their own usage rows
alter table public.import_usage enable row level security;

create policy "import_usage_select_own"
  on public.import_usage for select
  using (user_id = auth.uid());

create policy "import_usage_insert_own"
  on public.import_usage for insert
  with check (user_id = auth.uid());

create policy "import_usage_update_own"
  on public.import_usage for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "import_usage_delete_own"
  on public.import_usage for delete
  using (user_id = auth.uid());
