"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import {
  MAX_LESSON_TITLE,
  MAX_VIDEO_URL,
  parseBulkLessons,
  validateTitle,
  validateVideoUrl,
  type ParsedBulkLesson,
} from "@/lib/validation";

interface BulkAddModalProps {
  topicTitle: string;
  onClose: () => void;
  onAddLessons: (lessons: ParsedBulkLesson[]) => Promise<void>;
}

export function BulkAddModal({
  topicTitle,
  onClose,
  onAddLessons,
}: BulkAddModalProps) {
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [singleTitle, setSingleTitle] = useState("");
  const [singleUrl, setSingleUrl] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);

    let toAdd: ParsedBulkLesson[] = [];

    if (mode === "single") {
      const titleCheck = validateTitle(singleTitle, MAX_LESSON_TITLE);
      const urlCheck = validateVideoUrl(singleUrl);
      const nextErrors: string[] = [];
      if (titleCheck.error) nextErrors.push(titleCheck.error);
      if (urlCheck.error) nextErrors.push(urlCheck.error);

      if (nextErrors.length > 0) {
        setErrors(nextErrors);
        return;
      }

      toAdd = [{ title: titleCheck.value, video_url: urlCheck.value }];
    } else {
      const parsed = parseBulkLessons(bulkText);
      if (parsed.errors.length > 0) {
        setErrors(parsed.errors);
        return;
      }
      toAdd = parsed.lessons;
    }

    setSubmitting(true);
    try {
      await onAddLessons(toAdd);
      onClose();
    } catch (err) {
      setErrors([
        err instanceof Error
          ? err.message
          : "Could not add lessons. Please try again.",
      ]);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-lessons-title"
    >
      <div className="surface-card w-full max-w-lg p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="add-lessons-title"
              className="text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Add lessons to {topicTitle}
            </h2>
            <p
              className="mt-0.5 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Add one lesson or paste multiple lines using{" "}
              <code className="text-xs">Title | link</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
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

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setMode("single");
              setErrors([]);
            }}
            className="min-h-[44px] flex-1 rounded-xl px-3 text-sm font-medium"
            style={{
              backgroundColor:
                mode === "single" ? "var(--accent-soft)" : "var(--surface-subtle)",
              color:
                mode === "single" ? "var(--accent-text)" : "var(--text-secondary)",
              border: `1px solid ${
                mode === "single" ? "var(--accent)" : "var(--surface-border)"
              }`,
            }}
          >
            Single lesson
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("bulk");
              setErrors([]);
            }}
            className="min-h-[44px] flex-1 rounded-xl px-3 text-sm font-medium"
            style={{
              backgroundColor:
                mode === "bulk" ? "var(--accent-soft)" : "var(--surface-subtle)",
              color:
                mode === "bulk" ? "var(--accent-text)" : "var(--text-secondary)",
              border: `1px solid ${
                mode === "bulk" ? "var(--accent)" : "var(--surface-border)"
              }`,
            }}
          >
            Bulk add
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === "single" ? (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="lesson-title-input"
                  className="block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Lesson title
                </label>
                <input
                  id="lesson-title-input"
                  type="text"
                  value={singleTitle}
                  onChange={(e) => setSingleTitle(e.target.value)}
                  placeholder="e.g. Loops and Iteration"
                  maxLength={MAX_LESSON_TITLE}
                  className="min-h-[44px] w-full rounded-xl px-3.5 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--surface-card-solid)",
                    color: "var(--text-primary)",
                    border: "1px solid var(--surface-border)",
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lesson-url-input"
                  className="block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  YouTube or video link (optional)
                </label>
                <input
                  id="lesson-url-input"
                  type="url"
                  value={singleUrl}
                  onChange={(e) => setSingleUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  maxLength={MAX_VIDEO_URL}
                  className="min-h-[44px] w-full rounded-xl px-3.5 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--surface-card-solid)",
                    color: "var(--text-primary)",
                    border: "1px solid var(--surface-border)",
                  }}
                />
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="bulk-lessons-textarea"
                className="block text-sm font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                One lesson per line
              </label>
              <textarea
                id="bulk-lessons-textarea"
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={
                  "Variables | https://www.youtube.com/watch?v=example\nLoops | https://youtu.be/example2\nFunctions"
                }
                className="w-full rounded-xl p-3.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--surface-card-solid)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--surface-border)",
                }}
              />
            </div>
          )}

          {errors.length > 0 ? (
            <div
              role="alert"
              className="space-y-1 rounded-xl px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger-text)",
              }}
            >
              {errors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[44px] rounded-xl px-4 text-sm font-medium"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-on-accent)",
              }}
            >
              {submitting
                ? "Saving..."
                : mode === "single"
                ? "Add lesson"
                : "Add all lessons"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
