"use client";

import { useMemo, useState } from "react";
import { Download, RefreshCw, Youtube } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Lesson, Subject, Track } from "@/lib/types";
import type { ParsedBulkLesson } from "@/lib/validation";
import {
  computeTimeProgress,
  formatDurationCompact,
  type ImportedLessonPreview,
  type ImportedPlaylistPreview,
} from "@/lib/youtube";
import {
  buildBackupPayload,
  type StudyTrackerBackup,
} from "@/lib/backup";
import { STARTER_TOPICS } from "@/lib/starter-topics";
import { TopicForm } from "@/components/TopicForm";
import { TopicCard } from "@/components/TopicCard";
import { BulkAddModal } from "@/components/BulkAddModal";
import { BackupModal } from "@/components/BackupModal";
import { YouTubeImportModal } from "@/components/YouTubeImportModal";
import { EmptyState } from "@/components/EmptyState";
import { ProgressBar } from "@/components/ProgressBar";
import { StreakStrip } from "@/components/StreakStrip";
import { getLocalDateString } from "@/lib/streak";

interface TrackerClientProps {
  userId: string;
  track: Track;
  initialSubjects: Subject[];
  initialLessons: Lesson[];
  initialStudiedDates: string[];
}

export function TrackerClient({
  userId,
  track,
  initialSubjects,
  initialLessons,
  initialStudiedDates,
}: TrackerClientProps) {
  const [subjects, setSubjects] = useState<Subject[]>(initialSubjects);
  const [lessons, setLessons] = useState<Lesson[]>(initialLessons);
  const [studiedDates, setStudiedDates] =
    useState<string[]>(initialStudiedDates);
  const [activeSubjectForAdd, setActiveSubjectForAdd] =
    useState<Subject | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [ytImportOpen, setYtImportOpen] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const lessonsBySubject = useMemo(() => {
    const map = new Map<string, Lesson[]>();
    for (const s of subjects) {
      map.set(s.id, []);
    }
    for (const l of lessons) {
      const list = map.get(l.subject_id) ?? [];
      list.push(l);
      map.set(l.subject_id, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at)
      );
    }
    return map;
  }, [subjects, lessons]);

  const handleRefresh = async () => {
    setGlobalError(null);
    setRefreshing(true);
    try {
      const supabase = createClient();
      const [subjRes, lessonRes, logRes] = await Promise.all([
        supabase
          .from("subjects")
          .select("*")
          .eq("track_id", track.id)
          .order("position", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("lessons")
          .select("*")
          .order("position", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("study_log")
          .select("studied_on")
          .eq("user_id", userId)
          .order("studied_on", { ascending: false }),
      ]);

      if (subjRes.error) throw subjRes.error;
      if (lessonRes.error) throw lessonRes.error;
      if (logRes.error) throw logRes.error;

      setSubjects(subjRes.data as Subject[]);
      setLessons(lessonRes.data as Lesson[]);
      setStudiedDates(
        Array.from(
          new Set((logRes.data ?? []).map((row) => String(row.studied_on)))
        )
      );
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : "Failed to refresh your data."
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddSubject = async (title: string) => {
    setGlobalError(null);
    const supabase = createClient();
    const nextPosition =
      subjects.length > 0
        ? Math.max(...subjects.map((s) => s.position)) + 1
        : 0;

    const { data, error } = await supabase
      .from("subjects")
      .insert({
        track_id: track.id,
        user_id: userId,
        title,
        position: nextPosition,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    setSubjects((prev) => [...prev, data as Subject]);
  };

  const handleRenameSubject = async (subjectId: string, title: string) => {
    setGlobalError(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("subjects")
      .update({ title })
      .eq("id", subjectId)
      .select()
      .single();

    if (error) throw new Error(error.message);
    setSubjects((prev) =>
      prev.map((s) => (s.id === subjectId ? (data as Subject) : s))
    );
  };

  const handleMoveSubject = async (
    subjectId: string,
    direction: "up" | "down"
  ) => {
    setGlobalError(null);
    const idx = subjects.findIndex((s) => s.id === subjectId);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= subjects.length) return;

    const reordered = [...subjects];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const updated = reordered.map((s, i) => ({ ...s, position: i }));
    const previous = subjects;
    setSubjects(updated);

    try {
      const supabase = createClient();
      const results = await Promise.all(
        updated.map((s) =>
          supabase
            .from("subjects")
            .update({ position: s.position })
            .eq("id", s.id)
        )
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw firstErr;
    } catch (err) {
      setSubjects(previous);
      setGlobalError(
        err instanceof Error ? err.message : "Could not reorder topics."
      );
    }
  };

  const handleDeleteSubject = async (subjectId: string) => {
    setGlobalError(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("subjects")
      .delete()
      .eq("id", subjectId);

    if (error) throw new Error(error.message);
    setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
    setLessons((prev) => prev.filter((l) => l.subject_id !== subjectId));
  };

  const completedCount = useMemo(
    () => lessons.filter((l) => l.done).length,
    [lessons]
  );
  const overallLessonPercent =
    lessons.length > 0
      ? Math.round((completedCount / lessons.length) * 100)
      : 0;
  const overallTimeProgress = useMemo(
    () => computeTimeProgress(lessons),
    [lessons]
  );
  const overallPercent = overallTimeProgress.hasDurationData
    ? overallTimeProgress.percent
    : overallLessonPercent;
  const overallProgressText = overallTimeProgress.hasDurationData
    ? `${formatDurationCompact(overallTimeProgress.watchedSeconds)} / ${formatDurationCompact(overallTimeProgress.totalSeconds)} (${overallPercent}%)`
    : `${completedCount} / ${lessons.length} (${overallPercent}%)`;

  const handleToggleLessonDone = async (
    lessonId: string,
    nextDone: boolean
  ) => {
    setGlobalError(null);
    const doneAt = nextDone ? new Date().toISOString() : null;
    const previous = lessons;

    setLessons((prev) =>
      prev.map((l) =>
        l.id === lessonId ? { ...l, done: nextDone, done_at: doneAt } : l
      )
    );

    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase
        .from("lessons")
        .update({ done: nextDone, done_at: doneAt })
        .eq("id", lessonId);

      if (updateErr) throw updateErr;

      if (nextDone) {
        const todayStr = getLocalDateString();
        const { error: logErr } = await supabase.from("study_log").insert({
          user_id: userId,
          lesson_id: lessonId,
          studied_on: todayStr,
          action: "completed",
        });
        if (logErr) throw logErr;

        setStudiedDates((prev) =>
          prev.includes(todayStr) ? prev : [todayStr, ...prev]
        );
      }
    } catch (err) {
      setLessons(previous);
      const msg =
        err instanceof Error ? err.message : "Could not update lesson status.";
      setGlobalError(msg);
      throw new Error(msg);
    }
  };

  const handleAddLessons = async (
    subjectId: string,
    newItems: ParsedBulkLesson[]
  ) => {
    setGlobalError(null);
    const supabase = createClient();
    const current = lessonsBySubject.get(subjectId) ?? [];
    const basePosition =
      current.length > 0
        ? Math.max(...current.map((l) => l.position)) + 1
        : 0;

    const rows = newItems.map((item, idx) => ({
      subject_id: subjectId,
      user_id: userId,
      title: item.title,
      video_url: item.video_url,
      position: basePosition + idx,
    }));

    const { data, error } = await supabase.from("lessons").insert(rows).select();
    if (error) throw new Error(error.message);
    setLessons((prev) => [...prev, ...(data as Lesson[])]);
  };

  const handleUpdateLesson = async (
    lessonId: string,
    updates: { title: string; video_url: string | null }
  ) => {
    setGlobalError(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("lessons")
      .update(updates)
      .eq("id", lessonId)
      .select()
      .single();

    if (error) throw new Error(error.message);
    setLessons((prev) =>
      prev.map((l) => (l.id === lessonId ? (data as Lesson) : l))
    );
  };

  const handleMoveLesson = async (
    subjectId: string,
    lessonId: string,
    direction: "up" | "down"
  ) => {
    setGlobalError(null);
    const list = lessonsBySubject.get(subjectId) ?? [];
    const idx = list.findIndex((l) => l.id === lessonId);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;

    const reordered = [...list];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const updatedPositions = new Map<string, number>();
    reordered.forEach((l, i) => updatedPositions.set(l.id, i));

    const previous = lessons;
    setLessons((prev) =>
      prev.map((l) =>
        updatedPositions.has(l.id)
          ? { ...l, position: updatedPositions.get(l.id)! }
          : l
      )
    );

    try {
      const supabase = createClient();
      const results = await Promise.all(
        reordered.map((l, i) =>
          supabase.from("lessons").update({ position: i }).eq("id", l.id)
        )
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw firstErr;
    } catch (err) {
      setLessons(previous);
      setGlobalError(
        err instanceof Error ? err.message : "Could not reorder lessons."
      );
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    setGlobalError(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("lessons")
      .delete()
      .eq("id", lessonId);

    if (error) throw new Error(error.message);
    setLessons((prev) => prev.filter((l) => l.id !== lessonId));
  };

  const handleLoadStarterTopics = async () => {
    setGlobalError(null);
    const supabase = createClient();
    const newSubjects: Subject[] = [];
    const newLessons: Lesson[] = [];

    for (let i = 0; i < STARTER_TOPICS.length; i++) {
      const seed = STARTER_TOPICS[i];
      const { data: insertedSubj, error: subjErr } = await supabase
        .from("subjects")
        .insert({
          track_id: track.id,
          user_id: userId,
          title: seed.title,
          position: i,
        })
        .select()
        .single();

      if (subjErr) throw new Error(subjErr.message);
      const subjRow = insertedSubj as Subject;
      newSubjects.push(subjRow);

      const lessonRows = seed.lessons.map((lessonTitle, j) => ({
        subject_id: subjRow.id,
        user_id: userId,
        title: lessonTitle,
        video_url: null,
        position: j,
      }));

      const { data: insertedLessons, error: lessonErr } = await supabase
        .from("lessons")
        .insert(lessonRows)
        .select();

      if (lessonErr) throw new Error(lessonErr.message);
      newLessons.push(...(insertedLessons as Lesson[]));
    }

    setSubjects((prev) => [...prev, ...newSubjects]);
    setLessons((prev) => [...prev, ...newLessons]);
  };

  const handleCreateYouTubePlaylists = async (
    playlists: ImportedPlaylistPreview[]
  ) => {
    setGlobalError(null);
    const supabase = createClient();
    const baseSubjPos =
      subjects.length > 0
        ? Math.max(...subjects.map((s) => s.position)) + 1
        : 0;

    const newSubjects: Subject[] = [];
    const newLessons: Lesson[] = [];

    for (let i = 0; i < playlists.length; i++) {
      const playlist = playlists[i];
      if (playlist.lessons.length === 0) continue;

      const { data: insertedSubj, error: subjErr } = await supabase
        .from("subjects")
        .insert({
          track_id: track.id,
          user_id: userId,
          title: playlist.title.slice(0, 120),
          position: baseSubjPos + i,
        })
        .select()
        .single();

      if (subjErr) throw new Error(subjErr.message);
      const subjRow = insertedSubj as Subject;
      newSubjects.push(subjRow);

      const lessonRows = playlist.lessons.map((item, j) => ({
        subject_id: subjRow.id,
        user_id: userId,
        title: item.title.slice(0, 200),
        video_url: item.video_url,
        duration_seconds: item.duration_seconds,
        last_position_seconds: 0,
        position: j,
      }));

      const { data: insertedLessons, error: lessonErr } = await supabase
        .from("lessons")
        .insert(lessonRows)
        .select();

      if (lessonErr) throw new Error(lessonErr.message);
      newLessons.push(...(insertedLessons as Lesson[]));
    }

    if (newSubjects.length > 0) {
      setSubjects((prev) => [...prev, ...newSubjects]);
    }
    if (newLessons.length > 0) {
      setLessons((prev) => [...prev, ...newLessons]);
    }
  };

  const handleAppendVideosToSubject = async (
    subjectId: string,
    newItems: ImportedLessonPreview[]
  ) => {
    setGlobalError(null);
    const supabase = createClient();
    const current = lessonsBySubject.get(subjectId) ?? [];
    const basePosition =
      current.length > 0
        ? Math.max(...current.map((l) => l.position)) + 1
        : 0;

    const rows = newItems.map((item, idx) => ({
      subject_id: subjectId,
      user_id: userId,
      title: item.title.slice(0, 200),
      video_url: item.video_url,
      duration_seconds: item.duration_seconds,
      last_position_seconds: 0,
      position: basePosition + idx,
    }));

    const { data, error } = await supabase.from("lessons").insert(rows).select();
    if (error) throw new Error(error.message);
    setLessons((prev) => [...prev, ...(data as Lesson[])]);
  };

  const handleExportBackup = (): StudyTrackerBackup => {
    return buildBackupPayload(track, subjects, lessons, studiedDates);
  };

  const handleImportBackup = async (backup: StudyTrackerBackup) => {
    setGlobalError(null);
    const supabase = createClient();
    const baseSubjPos =
      subjects.length > 0
        ? Math.max(...subjects.map((s) => s.position)) + 1
        : 0;

    const newSubjects: Subject[] = [];
    const newLessons: Lesson[] = [];

    for (let i = 0; i < backup.subjects.length; i++) {
      const s = backup.subjects[i];
      const { data: insertedSubj, error: subjErr } = await supabase
        .from("subjects")
        .insert({
          track_id: track.id,
          user_id: userId,
          title: s.title,
          group_label: s.group_label,
          position: baseSubjPos + i,
        })
        .select()
        .single();

      if (subjErr) throw new Error(subjErr.message);
      const subjRow = insertedSubj as Subject;
      newSubjects.push(subjRow);

      if (s.lessons.length > 0) {
        const lessonRows = s.lessons.map((l, j) => ({
          subject_id: subjRow.id,
          user_id: userId,
          title: l.title,
          video_url: l.video_url,
          notes: l.notes,
          position: j,
          done: l.done,
          done_at: l.done_at,
        }));

        const { data: insertedLessons, error: lessonErr } = await supabase
          .from("lessons")
          .insert(lessonRows)
          .select();

        if (lessonErr) throw new Error(lessonErr.message);
        newLessons.push(...(insertedLessons as Lesson[]));
      }
    }

    const existingDates = new Set(studiedDates);
    const datesToInsert = backup.study_log.filter(
      (entry) => !existingDates.has(entry.studied_on)
    );

    if (datesToInsert.length > 0) {
      const { error: logErr } = await supabase.from("study_log").insert(
        datesToInsert.map((entry) => ({
          user_id: userId,
          lesson_id: null,
          studied_on: entry.studied_on,
          action: entry.action,
        }))
      );
      if (logErr) throw new Error(logErr.message);
    }

    setSubjects((prev) => [...prev, ...newSubjects]);
    setLessons((prev) => [...prev, ...newLessons]);
    if (datesToInsert.length > 0) {
      setStudiedDates((prev) =>
        Array.from(
          new Set([...prev, ...datesToInsert.map((d) => d.studied_on)])
        )
      );
    }
  };

  return (
    <div className="space-y-5">
      <section className="surface-card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h1
              className="text-xl font-bold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              {track.title}
            </h1>
            <p
              className="text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              {subjects.length} {subjects.length === 1 ? "topic" : "topics"} ·{" "}
              {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setYtImportOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent-text)",
              }}
            >
              <Youtube className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Import from YouTube</span>
              <span className="sm:hidden">Import</span>
            </button>

            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Backup</span>
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              aria-label="Refresh topics and lessons"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl disabled:opacity-60"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        <div className="mb-4 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
            <span style={{ color: "var(--text-secondary)" }}>
              Overall progress
            </span>
            <span style={{ color: "var(--text-primary)" }}>
              {overallProgressText}
            </span>
          </div>
          <ProgressBar
            completed={completedCount}
            total={lessons.length}
            percentOverride={
              overallTimeProgress.hasDurationData
                ? overallTimeProgress.percent
                : undefined
            }
            label="Overall progress"
            valueText={
              overallTimeProgress.hasDurationData
                ? `${formatDurationCompact(overallTimeProgress.watchedSeconds)} of ${formatDurationCompact(overallTimeProgress.totalSeconds)} watched (${overallPercent}%), ${completedCount} of ${lessons.length} lessons completed`
                : `${completedCount} of ${lessons.length} lessons completed (${overallPercent}%)`
            }
          />
        </div>

        <div className="mb-4">
          <StreakStrip studiedDates={studiedDates} />
        </div>

        <TopicForm onSubmit={handleAddSubject} />
      </section>

      {globalError ? (
        <div
          role="alert"
          className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger-text)",
          }}
        >
          <span>{globalError}</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[44px] rounded-xl px-3 text-xs font-semibold"
            style={{
              backgroundColor: "var(--surface-card-solid)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
            }}
          >
            Retry
          </button>
        </div>
      ) : null}

      {subjects.length === 0 ? (
        <EmptyState onLoadStarterTopics={handleLoadStarterTopics} />
      ) : (
        <div className="space-y-4">
          {subjects.map((subject, idx) => (
            <TopicCard
              key={subject.id}
              subject={subject}
              lessons={lessonsBySubject.get(subject.id) ?? []}
              isFirst={idx === 0}
              isLast={idx === subjects.length - 1}
              onRenameSubject={handleRenameSubject}
              onMoveSubject={handleMoveSubject}
              onDeleteSubject={handleDeleteSubject}
              onOpenAddLessons={(subj) => setActiveSubjectForAdd(subj)}
              onAppendVideos={handleAppendVideosToSubject}
              onToggleLessonDone={handleToggleLessonDone}
              onUpdateLesson={handleUpdateLesson}
              onMoveLesson={handleMoveLesson}
              onDeleteLesson={handleDeleteLesson}
            />
          ))}
        </div>
      )}

      {activeSubjectForAdd ? (
        <BulkAddModal
          topicTitle={activeSubjectForAdd.title}
          onClose={() => setActiveSubjectForAdd(null)}
          onAddLessons={(items) =>
            handleAddLessons(activeSubjectForAdd.id, items)
          }
        />
      ) : null}

      {backupOpen ? (
        <BackupModal
          onClose={() => setBackupOpen(false)}
          onExport={handleExportBackup}
          onImport={handleImportBackup}
        />
      ) : null}

      {ytImportOpen ? (
        <YouTubeImportModal
          onClose={() => setYtImportOpen(false)}
          onCreatePlaylists={handleCreateYouTubePlaylists}
        />
      ) : null}
    </div>
  );
}
