"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Clock, ListVideo, Loader2, X, Youtube } from "lucide-react";
import {
  MAX_IMPORT_LINES,
  formatDurationCompact,
  parseYouTubeUrlsBatch,
  type ImportedPlaylistPreview,
  type YouTubeImportResponse,
} from "@/lib/youtube";

interface YouTubeImportModalProps {
  onClose: () => void;
  onCreatePlaylists: (playlists: ImportedPlaylistPreview[]) => Promise<void>;
}

export function YouTubeImportModal({
  onClose,
  onCreatePlaylists,
}: YouTubeImportModalProps) {
  const [step, setStep] = useState<"input" | "preview">("input");
  const [rawUrls, setRawUrls] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [previews, setPreviews] = useState<ImportedPlaylistPreview[]>([]);
  const [remainingDailyImports, setRemainingDailyImports] = useState<number | null>(
    null
  );

  const handlePreview = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors([]);

    const check = parseYouTubeUrlsBatch(rawUrls, {
      playlistsOnly: true,
      maxLines: MAX_IMPORT_LINES,
    });
    if (check.errors.length > 0 || check.items.length === 0) {
      setFieldErrors(check.errors);
      return;
    }

    setLoadingPreview(true);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawUrls,
          mode: "playlists",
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
          setError(payload.error ?? "Could not fetch playlists from YouTube.");
        }
        return;
      }

      const playlists = payload.playlists ?? [];
      if (playlists.length === 0) {
        setError("No valid playlists were returned.");
        return;
      }

      setPreviews(playlists);
      setRemainingDailyImports(
        typeof payload.remainingDailyImports === "number"
          ? payload.remainingDailyImports
          : null
      );
      setStep("preview");
    } catch {
      setError("Network error while contacting YouTube import service. Please try again.");
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCreate = async () => {
    setError(null);
    setCreating(true);
    try {
      await onCreatePlaylists(previews);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create topics from these playlists."
      );
    } finally {
      setCreating(false);
    }
  };

  const totalVideosToCreate = previews.reduce(
    (sum, p) => sum + p.lessons.length,
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="yt-import-title"
    >
      <div className="surface-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent-text)",
              }}
              aria-hidden="true"
            >
              <Youtube className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="yt-import-title"
                className="text-base font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Import from YouTube
              </h2>
              <p
                className="mt-0.5 text-sm"
                style={{ color: "var(--text-secondary)" }}
              >
                {step === "input"
                  ? "Paste one or more playlist links (one per line). Each playlist creates its own topic."
                  : "Review your playlists before creating topics."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loadingPreview || creating}
            aria-label="Close YouTube import dialog"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl disabled:opacity-60"
            style={{
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {step === "input" ? (
          <form onSubmit={handlePreview} className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="yt-playlist-urls"
                className="block text-sm font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                Playlist links (one per line)
              </label>
              <textarea
                id="yt-playlist-urls"
                rows={5}
                value={rawUrls}
                onChange={(e) => setRawUrls(e.target.value)}
                disabled={loadingPreview}
                placeholder={
                  "https://www.youtube.com/playlist?list=PL...\nhttps://www.youtube.com/playlist?list=PL..."
                }
                className="w-full rounded-xl p-3.5 text-sm outline-none disabled:opacity-60"
                style={{
                  backgroundColor: "var(--surface-card-solid)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--surface-border)",
                }}
              />
              <p
                className="text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Supports youtube.com and youtu.be playlist links. Up to 200 videos per playlist, {MAX_IMPORT_LINES} links per import.
              </p>
            </div>

            {fieldErrors.length > 0 ? (
              <div
                role="alert"
                className="space-y-1 rounded-xl px-3.5 py-2.5 text-sm"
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
                className="rounded-xl px-3.5 py-2.5 text-sm"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger-text)",
                }}
              >
                {error}
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={loadingPreview}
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
                disabled={loadingPreview}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-on-accent)",
                }}
              >
                {loadingPreview ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Fetching preview...</span>
                  </>
                ) : (
                  <span>Preview playlists</span>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="space-y-2.5">
              {previews.map((playlist) => (
                <div
                  key={playlist.playlistId}
                  className="rounded-xl p-3.5"
                  style={{
                    backgroundColor: "var(--surface-subtle)",
                    border: "1px solid var(--surface-border)",
                  }}
                >
                  <p
                    className="break-words text-sm font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {playlist.title}
                  </p>
                  <div
                    className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <ListVideo className="h-3.5 w-3.5" aria-hidden="true" />
                      {playlist.lessons.length}{" "}
                      {playlist.lessons.length === 1 ? "video" : "videos"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDurationCompact(playlist.totalDurationSeconds)} total
                    </span>
                  </div>

                  {playlist.skippedCount > 0 ? (
                    <p
                      className="mt-2 inline-flex items-center gap-1.5 text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Skipped {playlist.skippedCount} deleted or private{" "}
                      {playlist.skippedCount === 1 ? "video" : "videos"}.
                    </p>
                  ) : null}

                  {playlist.truncated ? (
                    <p
                      className="mt-1 text-xs"
                      style={{ color: "var(--danger-text)" }}
                    >
                      Playlist exceeds 200 videos; only the first 200 will be imported.
                    </p>
                  ) : null}

                  {playlist.lessons.length === 0 ? (
                    <p
                      className="mt-2 text-xs"
                      style={{ color: "var(--danger-text)" }}
                    >
                      No importable public videos found in this playlist.
                    </p>
                  ) : null}
                </div>
              ))}
            </div>

            {remainingDailyImports !== null ? (
              <p
                className="text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {remainingDailyImports} YouTube{" "}
                {remainingDailyImports === 1 ? "import" : "imports"} remaining today.
              </p>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-xl px-3.5 py-2.5 text-sm"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger-text)",
                }}
              >
                {error}
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={() => {
                  setStep("input");
                  setError(null);
                }}
                disabled={creating}
                className="min-h-[44px] rounded-xl px-4 text-sm font-medium"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--surface-border)",
                }}
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleCreate}
                disabled={creating || totalVideosToCreate === 0}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-on-accent)",
                }}
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Creating topics...</span>
                  </>
                ) : (
                  <span>
                    Create {previews.length}{" "}
                    {previews.length === 1 ? "topic" : "topics"}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
