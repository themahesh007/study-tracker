"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
  Youtube,
} from "lucide-react";
import type { Lesson, Subject } from "@/lib/types";
import {
  computeTimeProgress,
  formatDurationCompact,
  type ImportedLessonPreview,
} from "@/lib/youtube";
import { MAX_TOPIC_TITLE, validateTitle } from "@/lib/validation";
import { LessonRow } from "@/components/LessonRow";
import { ProgressBar } from "@/components/ProgressBar";
import { AddVideosBox } from "@/components/AddVideosBox";

interface TopicCardProps {
  subject: Subject;
  lessons: Lesson[];
  isFirst: boolean;
  isLast: boolean;
  onRenameSubject: (subjectId: string, title: string) => Promise<void>;
  onMoveSubject: (subjectId: string, direction: "up" | "down") => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onOpenAddLessons: (subject: Subject) => void;
  onAppendVideos: (
    subjectId: string,
    lessons: ImportedLessonPreview[]
  ) => Promise<void>;
  onToggleLessonDone: (lessonId: string, nextDone: boolean) => Promise<void>;
  onUpdateLesson: (
    lessonId: string,
    updates: { title: string; video_url: string | null }
  ) => Promise<void>;
  onMoveLesson: (
    subjectId: string,
    lessonId: string,
    direction: "up" | "down"
  ) => Promise<void>;
  onDeleteLesson: (lessonId: string) => Promise<void>;
}

export function TopicCard({
  subject,
  lessons,
  isFirst,
  isLast,
  onRenameSubject,
  onMoveSubject,
  onDeleteSubject,
  onOpenAddLessons,
  onAppendVideos,
  onToggleLessonDone,
  onUpdateLesson,
  onMoveLesson,
  onDeleteLesson,
}: TopicCardProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(subject.title);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [addVideosOpen, setAddVideosOpen] = useState(false);

  useEffect(() => {
    if (!confirmingDelete) return;
    const timer = window.setTimeout(() => setConfirmingDelete(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmingDelete]);

  const doneCount = lessons.filter((l) => l.done).length;
  const lessonPercent =
    lessons.length > 0 ? Math.round((doneCount / lessons.length) * 100) : 0;
  const timeProgress = computeTimeProgress(lessons);
  const displayPercent = timeProgress.hasDurationData
    ? timeProgress.percent
    : lessonPercent;
  const progressText = timeProgress.hasDurationData
    ? `${formatDurationCompact(timeProgress.watchedSeconds)} of ${formatDurationCompact(timeProgress.totalSeconds)} watched (${displayPercent}%) · ${doneCount} / ${lessons.length} done`
    : `${doneCount} / ${lessons.length} done (${displayPercent}%)`;

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateTitle(titleInput, MAX_TOPIC_TITLE);
    if (check.error) {
      setError(check.error);
      return;
    }

    setSaving(true);
    try {
      await onRenameSubject(subject.id, check.value);
      setEditingTitle(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename topic.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    setSaving(true);
    try {
      await onDeleteSubject(subject.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete topic.");
      setSaving(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <section className="surface-card interactive-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {editingTitle ? (
          <form
            onSubmit={handleRenameSubmit}
            className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              maxLength={MAX_TOPIC_TITLE}
              aria-label="Edit topic title"
              className="min-h-[44px] flex-1 rounded-xl px-3 text-sm outline-none"
              style={{
                backgroundColor: "var(--surface-card-solid)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold disabled:opacity-60"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-on-accent)",
                }}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Save</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingTitle(false);
                  setTitleInput(subject.title);
                  setError(null);
                }}
                disabled={saving}
                aria-label="Cancel rename"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--surface-border)",
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        ) : (
          <div className="min-w-0 flex-1">
            <h2
              className="break-words text-lg font-semibold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              {subject.title}
            </h2>
            <p
              className="text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              {progressText}
            </p>
          </div>
        )}

        {!editingTitle ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAddVideosOpen((prev) => !prev)}
              aria-expanded={addVideosOpen}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium"
              style={{
                backgroundColor: addVideosOpen
                  ? "var(--accent-soft)"
                  : "var(--surface-subtle)",
                color: addVideosOpen
                  ? "var(--accent-text)"
                  : "var(--text-primary)",
                border: `1px solid ${
                  addVideosOpen ? "var(--accent)" : "var(--surface-border)"
                }`,
              }}
            >
              <Youtube className="h-4 w-4" aria-hidden="true" />
              <span>Add videos</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddLessons(subject)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent-text)",
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add lessons</span>
            </button>

            <button
              type="button"
              onClick={() => onMoveSubject(subject.id, "up")}
              disabled={isFirst || saving}
              aria-label={`Move topic ${subject.title} up`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl disabled:opacity-40"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onMoveSubject(subject.id, "down")}
              disabled={isLast || saving}
              aria-label={`Move topic ${subject.title} down`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl disabled:opacity-40"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setTitleInput(subject.title);
                setEditingTitle(true);
                setConfirmingDelete(false);
              }}
              disabled={saving}
              aria-label={`Rename topic ${subject.title}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>

            {confirmingDelete ? (
              <>
                <button
                  type="button"
                  onClick={handleDeleteClick}
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--danger)",
                    color: "#ffffff",
                  }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center rounded-xl px-2.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--surface-subtle)",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--surface-border)",
                  }}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleDeleteClick}
                disabled={saving}
                aria-label={`Delete topic ${subject.title}`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  color: "var(--danger-text)",
                  border: "1px solid var(--surface-border)",
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-2 text-xs"
          style={{ color: "var(--danger-text)" }}
        >
          {error}
        </p>
      ) : null}

      <div className="mt-3">
        <ProgressBar
          completed={doneCount}
          total={lessons.length}
          percentOverride={
            timeProgress.hasDurationData ? timeProgress.percent : undefined
          }
          label={`${subject.title} progress`}
          valueText={progressText}
        />
      </div>

      {addVideosOpen ? (
        <AddVideosBox
          topicTitle={subject.title}
          existingLessons={lessons}
          onClose={() => setAddVideosOpen(false)}
          onAppendVideos={(items) => onAppendVideos(subject.id, items)}
        />
      ) : null}

      <div className="mt-4 space-y-2">
        {lessons.length === 0 ? (
          <div
            className="rounded-xl px-4 py-5 text-center text-sm"
            style={{
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text-secondary)",
              border: "1px dashed var(--surface-border)",
            }}
          >
            No lessons yet. Click <strong>Add lessons</strong> to add one or
            bulk-add lines like <code className="text-xs">Loops | link</code>.
          </div>
        ) : (
          lessons.map((lesson, idx) => (
            <LessonRow
              key={lesson.id}
              lesson={lesson}
              isFirst={idx === 0}
              isLast={idx === lessons.length - 1}
              onToggleDone={onToggleLessonDone}
              onUpdate={onUpdateLesson}
              onMove={(lessonId, direction) =>
                onMoveLesson(subject.id, lessonId, direction)
              }
              onDelete={onDeleteLesson}
            />
          ))
        )}
      </div>
    </section>
  );
}
