-- Phase 1 Schema for Study Tracker (PLAN.md Section 2)
-- One data model: track > subjects > lessons, plus profiles and study_log.

create extension if not exists "pgcrypto";

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  mode text not null default 'career' check (mode in ('career', 'college')),
  created_at timestamptz not null default now()
);

-- 2. tracks
create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  mode text not null default 'career' check (mode in ('career', 'college')),
  template_id uuid null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- 3. subjects (career: "topic"; college: "subject")
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  group_label text null check (group_label is null or char_length(group_label) <= 80),
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- 4. lessons (career: lesson; college: unit/chapter)
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  video_url text null check (video_url is null or char_length(video_url) <= 500),
  notes text null check (notes is null or char_length(notes) <= 2000),
  position int not null default 0,
  done boolean not null default false,
  done_at timestamptz null,
  created_at timestamptz not null default now()
);

-- 5. study_log (powers 7-day strip and streak; never stored as counters)
create table if not exists public.study_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid null references public.lessons(id) on delete set null,
  studied_on date not null,
  action text not null check (action in ('completed', 'reviewed', 'watched')),
  created_at timestamptz not null default now()
);

-- Indexes on user_id and foreign keys
create index if not exists idx_tracks_user_id on public.tracks(user_id);
create index if not exists idx_subjects_user_id on public.subjects(user_id);
create index if not exists idx_subjects_track_id on public.subjects(track_id);
create index if not exists idx_lessons_user_id on public.lessons(user_id);
create index if not exists idx_lessons_subject_id on public.lessons(subject_id);
create index if not exists idx_study_log_user_id on public.study_log(user_id);
create index if not exists idx_study_log_lesson_id on public.study_log(lesson_id);
create index if not exists idx_study_log_user_studied_on on public.study_log(user_id, studied_on);

