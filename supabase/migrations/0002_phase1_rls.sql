-- Phase 1 Row Level Security (RLS) Policies
-- Every table enforces user_id = auth.uid() (or id = auth.uid() on profiles).

alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
alter table public.subjects enable row level security;
alter table public.lessons enable row level security;
alter table public.study_log enable row level security;

-- profiles
create policy "profiles_select_own"
  on public.profiles for select
  using (id = auth.uid());

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_delete_own"
  on public.profiles for delete
  using (id = auth.uid());

-- tracks
create policy "tracks_select_own"
  on public.tracks for select
  using (user_id = auth.uid());

create policy "tracks_insert_own"
  on public.tracks for insert
  with check (user_id = auth.uid());

create policy "tracks_update_own"
  on public.tracks for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "tracks_delete_own"
  on public.tracks for delete
  using (user_id = auth.uid());

-- subjects (also verify parent track belongs to auth.uid())
create policy "subjects_select_own"
  on public.subjects for select
  using (user_id = auth.uid());

create policy "subjects_insert_own"
  on public.subjects for insert
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.tracks t
      where t.id = track_id and t.user_id = auth.uid()
    )
  );

create policy "subjects_update_own"
  on public.subjects for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.tracks t
      where t.id = track_id and t.user_id = auth.uid()
    )
  );

create policy "subjects_delete_own"
  on public.subjects for delete
  using (user_id = auth.uid());

-- lessons (also verify parent subject belongs to auth.uid())
create policy "lessons_select_own"
  on public.lessons for select
  using (user_id = auth.uid());

create policy "lessons_insert_own"
  on public.lessons for insert
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = auth.uid()
    )
  );

create policy "lessons_update_own"
  on public.lessons for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = auth.uid()
    )
  );

create policy "lessons_delete_own"
  on public.lessons for delete
  using (user_id = auth.uid());

-- study_log
create policy "study_log_select_own"
  on public.study_log for select
  using (user_id = auth.uid());

create policy "study_log_insert_own"
  on public.study_log for insert
  with check (
    user_id = auth.uid()
    and (
      lesson_id is null
      or exists (
        select 1 from public.lessons l
        where l.id = lesson_id and l.user_id = auth.uid()
      )
    )
  );

create policy "study_log_update_own"
  on public.study_log for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "study_log_delete_own"
  on public.study_log for delete
  using (user_id = auth.uid());

