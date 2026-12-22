"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  ExternalLink,
  Pencil,
  Play,
  Trash2,
  X,
} from "lucide-react";
import type { Lesson } from "@/lib/types";
import {
  MAX_LESSON_TITLE,
  MAX_VIDEO_URL,
  validateTitle,
  validateVideoUrl,
} from "@/lib/validation";
import { extractYouTubeVideoId, formatDurationCompact } from "@/lib/youtube";

interface LessonRowProps {
  lesson: Lesson;
  isFirst: boolean;
  isLast: boolean;
  onToggleDone: (lessonId: string, nextDone: boolean) => Promise<void>;
  onUpdate: (
    lessonId: string,
    updates: { title: string; video_url: string | null }
  ) => Promise<void>;
  onMove: (lessonId: string, direction: "up" | "down") => Promise<void>;
  onDelete: (lessonId: string) => Promise<void>;
}

export function LessonRow({
  lesson,
  isFirst,
  isLast,
  onToggleDone,
  onUpdate,
  onMove,
  onDelete,
}: LessonRowProps) {
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(lesson.title);
  const [editUrl, setEditUrl] = useState(lesson.video_url ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!confirmingDelete) return;
    const timer = window.setTimeout(() => setConfirmingDelete(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmingDelete]);

  const safeHref = (() => {
    if (!lesson.video_url) return null;
    try {
      const parsed = new URL(lesson.video_url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  })();

  const isYouTube = Boolean(extractYouTubeVideoId(lesson.video_url));

  const handleToggle = async () => {
    setError(null);
    setSaving(true);
    try {
      await onToggleDone(lesson.id, !lesson.done);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update completion."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const titleCheck = validateTitle(editTitle, MAX_LESSON_TITLE);
    if (titleCheck.error) {
      setError(titleCheck.error);
      return;
    }

    const urlCheck = validateVideoUrl(editUrl);
    if (urlCheck.error) {
      setError(urlCheck.error);
      return;
    }

    setSaving(true);
    try {
      await onUpdate(lesson.id, {
        title: titleCheck.value,
        video_url: urlCheck.value,
      });
      setEditing(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update lesson."
      );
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
      await onDelete(lesson.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete lesson."
      );
      setSaving(false);
      setConfirmingDelete(false);
    }
  };

  if (editing) {
    return (
      <form
        onSubmit={handleSave}
        className="space-y-2.5 rounded-xl p-3"
        style={{
          backgroundColor: "var(--surface-subtle)",
          border: "1px solid var(--surface-border)",
        }}
      >
        <input
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          maxLength={MAX_LESSON_TITLE}
          aria-label="Edit lesson title"
          className="min-h-[44px] w-full rounded-xl px-3 text-sm outline-none"
          style={{
            backgroundColor: "var(--surface-card-solid)",
            color: "var(--text-primary)",
            border: "1px solid var(--surface-border)",
          }}
        />
        <input
          type="url"
          value={editUrl}
          onChange={(e) => setEditUrl(e.target.value)}
          placeholder="Optional video link (https://...)"
          maxLength={MAX_VIDEO_URL}
          aria-label="Edit video link"
          className="min-h-[44px] w-full rounded-xl px-3 text-sm outline-none"
          style={{
            backgroundColor: "var(--surface-card-solid)",
            color: "var(--text-primary)",
            border: "1px solid var(--surface-border)",
          }}
        />
        {error ? (
          <p
            role="alert"
            className="text-xs"
            style={{ color: "var(--danger-text)" }}
          >
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setEditTitle(lesson.title);
              setEditUrl(lesson.video_url ?? "");
              setError(null);
            }}
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium"
            style={{
              backgroundColor: "var(--surface-card-solid)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Cancel</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-on-accent)",
            }}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? "Saving..." : "Save"}</span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <div
      className="flex flex-col gap-2 rounded-xl px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between"
      style={{
        backgroundColor: "var(--surface-subtle)",
        border: "1px solid var(--surface-border)",
      }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
        <button
          type="button"
          onClick={handleToggle}
          disabled={saving}
          aria-pressed={lesson.done}
          aria-label={
            lesson.done
              ? `Mark ${lesson.title} as not done`
              : `Mark ${lesson.title} as done`
          }
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl disabled:opacity-60"
        >
          <span
            className="flex h-6 w-6 items-center justify-center rounded-md border-2 transition-colors"
            style={{
              backgroundColor: lesson.done
                ? "var(--accent)"
                : "var(--surface-card-solid)",
              borderColor: lesson.done
                ? "var(--accent)"
                : "var(--text-muted)",
              color: "var(--accent-on-accent)",
            }}
          >
            {lesson.done ? (
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
            ) : null}
          </span>
        </button>

        <div className="min-w-0 flex-1 py-1 sm:py-0">
          <p
            className={`break-words text-sm font-medium ${
              lesson.done ? "line-through" : ""
            }`}
            style={{
              color: lesson.done
                ? "var(--text-muted)"
                : "var(--text-primary)",
            }}
          >
            {lesson.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {isYouTube ? (
              <Link
                href={`/tracker/lessons/${lesson.id}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline sm:min-h-[32px]"
                style={{ color: "var(--accent-text)" }}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Watch</span>
              </Link>
            ) : safeHref ? (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline sm:min-h-[32px]"
                style={{ color: "var(--accent-text)" }}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Watch</span>
              </a>
            ) : null}

            {lesson.duration_seconds ? (
              <span
                className="inline-flex items-center gap-1 text-xs tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatDurationCompact(lesson.duration_seconds)}
              </span>
            ) : null}
          </div>
          {error ? (
            <p
              role="alert"
              className="mt-1 text-xs"
              style={{ color: "var(--danger-text)" }}
            >
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onMove(lesson.id, "up")}
          disabled={isFirst || saving}
          aria-label={`Move ${lesson.title} up`}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl disabled:opacity-40"
          style={{
            backgroundColor: "var(--surface-card-solid)",
            color: "var(--text-primary)",
            border: "1px solid var(--surface-border)",
          }}
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onMove(lesson.id, "down")}
          disabled={isLast || saving}
          aria-label={`Move ${lesson.title} down`}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl disabled:opacity-40"
          style={{
            backgroundColor: "var(--surface-card-solid)",
            color: "var(--text-primary)",
            border: "1px solid var(--surface-border)",
          }}
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            setEditTitle(lesson.title);
            setEditUrl(lesson.video_url ?? "");
            setEditing(true);
            setConfirmingDelete(false);
          }}
          disabled={saving}
          aria-label={`Edit ${lesson.title}`}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
          style={{
            backgroundColor: "var(--surface-card-solid)",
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
                backgroundColor: "var(--surface-card-solid)",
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
            aria-label={`Delete ${lesson.title}`}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
            style={{
              backgroundColor: "var(--surface-card-solid)",
              color: "var(--danger-text)",
              border: "1px solid var(--surface-border)",
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
