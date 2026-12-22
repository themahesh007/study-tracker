"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Clock, ListVideo, Loader2, X, Youtube } from "lucide-react";
import type { Lesson } from "@/lib/types";
import {
  MAX_IMPORT_LINES,
  extractYouTubeVideoId,
  formatDurationCompact,
  parseYouTubeUrlsBatch,
  type ImportedLessonPreview,
  type YouTubeImportResponse,
} from "@/lib/youtube";

interface AddVideosBoxProps {
  topicTitle: string;
  existingLessons: Lesson[];
  onClose: () => void;
  onAppendVideos: (lessons: ImportedLessonPreview[]) => Promise<void>;
}

export function AddVideosBox({
  topicTitle,
  existingLessons,
  onClose,
  onAppendVideos,
}: AddVideosBoxProps) {
  const [step, setStep] = useState<"input" | "preview">("input");
  const [rawUrls, setRawUrls] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [pendingLessons, setPendingLessons] = useState<ImportedLessonPreview[]>([]);
  const [duplicateTitles, setDuplicateTitles] = useState<string[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [truncatedCount, setTruncatedCount] = useState(0);
  const [usedOEmbedFallback, setUsedOEmbedFallback] = useState(false);
  const [totalDurationSeconds, setTotalDurationSeconds] = useState(0);

  const handleFetchPreview = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors([]);

    const check = parseYouTubeUrlsBatch(rawUrls, {
      playlistsOnly: false,
      maxLines: MAX_IMPORT_LINES,
    });
    if (check.errors.length > 0 || check.items.length === 0) {
      setFieldErrors(check.errors);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawUrls,
          mode: "mixed",
        }),
      });

      const payload = (await res.json()) as Partial<YouTubeImportResponse> & {
        error?: string;
        errors?: string[];
      };

      if (!res.ok) {
        if (payload.errors && payload.errors.length > 0) {
          setFieldErrors(payload.errors);
        } else {
          setError(payload.error ?? "Could not fetch videos from YouTube.");
        }
        return;
      }

      const collected: ImportedLessonPreview[] = [];
      let totalSkipped = 0;
      let totalTruncated = 0;
      let totalDuration = 0;
      let oembedUsed = false;

      for (const pl of payload.playlists ?? []) {
        totalSkipped += pl.skippedCount;
        if (pl.truncated) totalTruncated += 1;
        totalDuration += pl.totalDurationSeconds;
        for (const l of pl.lessons) {
          collected.push({ ...l, position: collected.length });
        }
      }

      if (payload.videos) {
        totalSkipped += payload.videos.skippedCount;
        totalDuration += payload.videos.totalDurationSeconds;
        if (payload.videos.usedOEmbedFallback) oembedUsed = true;
        for (const l of payload.videos.lessons) {
          collected.push({ ...l, position: collected.length });
        }
      }

      if (collected.length === 0) {
        setError(
          totalSkipped > 0
            ? `All ${totalSkipped} video(s) were deleted or private and could not be imported.`
            : "No valid public videos were found in the pasted links."
        );
        return;
      }

      // Detect duplicates against existing lessons in THIS topic (warn, do not silently skip)
      const existingIds = new Set<string>();
      for (const lesson of existingLessons) {
        const id = extractYouTubeVideoId(lesson.video_url);
        if (id) existingIds.add(id);
      }

      const dupTitles: string[] = [];
      for (const item of collected) {
        if (existingIds.has(item.videoId)) {
          dupTitles.push(item.title);
        }
      }

      setPendingLessons(collected);
      setDuplicateTitles(dupTitles);
      setSkippedCount(totalSkipped);
      setTruncatedCount(totalTruncated);
      setTotalDurationSeconds(totalDuration);
      setUsedOEmbedFallback(oembedUsed);
      setStep("preview");
    } catch {
      setError("Network error while fetching videos. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAdd = async () => {
    setError(null);
    setSaving(true);
    try {
      await onAppendVideos(pendingLessons);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not add videos to this topic."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="mt-3 rounded-xl p-3.5 sm:p-4"
      style={{
        backgroundColor: "var(--surface-subtle)",
        border: "1px solid var(--surface-border)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Youtube
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Add videos to {topicTitle}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={loading || saving}
          aria-label="Close add videos box"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl disabled:opacity-60"
          style={{
            backgroundColor: "var(--surface-card-solid)",
            color: "var(--text-primary)",
            border: "1px solid var(--surface-border)",
          }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {step === "input" ? (
        <form onSubmit={handleFetchPreview} className="mt-2.5 space-y-2.5">
          <label
            htmlFor={`add-videos-${topicTitle}`}
            className="block text-xs"
            style={{ color: "var(--text-secondary)" }}
          >
            Paste YouTube video or playlist links (one per line). Up to{" "}
            {MAX_IMPORT_LINES} links at once.
          </label>
          <textarea
            id={`add-videos-${topicTitle}`}
            rows={4}
            value={rawUrls}
            onChange={(e) => setRawUrls(e.target.value)}
            disabled={loading}
            placeholder={
              "https://www.youtube.com/watch?v=...\nhttps://youtu.be/...\nhttps://www.youtube.com/playlist?list=PL..."
            }
            className="w-full rounded-xl p-3 text-sm outline-none disabled:opacity-60"
            style={{
              backgroundColor: "var(--surface-card-solid)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
            }}
          />

          {fieldErrors.length > 0 ? (
            <div
              role="alert"
              className="space-y-1 rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger-text)",
              }}
            >
              {fieldErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger-text)",
              }}
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="min-h-[44px] rounded-xl px-4 text-sm font-medium"
              style={{
                backgroundColor: "var(--surface-card-solid)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-on-accent)",
              }}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Fetching...</span>
                </>
              ) : (
                <span>Preview videos</span>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 space-y-2.5">
          <div
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            <span className="inline-flex items-center gap-1">
              <ListVideo className="h-3.5 w-3.5" aria-hidden="true" />
              Ready to add {pendingLessons.length}{" "}
              {pendingLessons.length === 1 ? "video" : "videos"}
            </span>
            {totalDurationSeconds > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatDurationCompact(totalDurationSeconds)} total
              </span>
            ) : null}
          </div>

          {duplicateTitles.length > 0 ? (
            <div
              role="alert"
              className="rounded-xl px-3 py-2.5 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger-text)",
              }}
            >
              <p className="inline-flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {duplicateTitles.length}{" "}
                {duplicateTitles.length === 1
                  ? "video is already in this topic"
                  : "videos are already in this topic"}
              </p>
              <p className="mt-1">
                Duplicate{duplicateTitles.length === 1 ? "" : "s"}:{" "}
                {duplicateTitles.slice(0, 3).join(", ")}
                {duplicateTitles.length > 3
                  ? ` and ${duplicateTitles.length - 3} more`
                  : ""}
                . Clicking Add anyway will append them again.
              </p>
            </div>
          ) : null}

          {skippedCount > 0 ? (
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Skipped {skippedCount} deleted or private{" "}
              {skippedCount === 1 ? "video" : "videos"}.
            </p>
          ) : null}

          {truncatedCount > 0 ? (
            <p className="text-xs" style={{ color: "var(--danger-text)" }}>
              A playlist exceeded 200 videos; only the first 200 were included.
            </p>
          ) : null}

          {usedOEmbedFallback ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Titles were fetched using YouTube oEmbed fallback (durations unavailable).
            </p>
          ) : null}

          <ul
            className="max-h-40 space-y-1 overflow-y-auto rounded-xl p-2 text-xs"
            style={{
              backgroundColor: "var(--surface-card-solid)",
              border: "1px solid var(--surface-border)",
              color: "var(--text-primary)",
            }}
          >
            {pendingLessons.map((item, idx) => (
              <li
                key={`${item.videoId}-${idx}`}
                className="flex items-center justify-between gap-2 px-1.5 py-1"
              >
                <span className="truncate">{item.title}</span>
                {item.duration_seconds ? (
                  <span
                    className="shrink-0 tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatDurationCompact(item.duration_seconds)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>

          {error ? (
            <div
              role="alert"
              className="rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger-text)",
              }}
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() => {
                setStep("input");
                setError(null);
              }}
              disabled={saving}
              className="min-h-[44px] rounded-xl px-4 text-sm font-medium"
              style={{
                backgroundColor: "var(--surface-card-solid)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleConfirmAdd}
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-on-accent)",
              }}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Adding...</span>
                </>
              ) : duplicateTitles.length > 0 ? (
                <span>Add anyway ({pendingLessons.length})</span>
              ) : (
                <span>Add {pendingLessons.length} {pendingLessons.length === 1 ? "video" : "videos"}</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
