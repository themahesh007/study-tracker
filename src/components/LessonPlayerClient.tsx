"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getLocalDateString } from "@/lib/streak";
import type { Lesson } from "@/lib/types";
import {
  extractYouTubeVideoId,
  formatDurationClock,
  formatDurationCompact,
} from "@/lib/youtube";

interface YTPlayer {
  destroy: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
}

interface YTPlayerEvent {
  data: number;
  target: YTPlayer;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    }
  ) => YTPlayer;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("YouTube player requires a browser."));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") prevReady();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error("YouTube IFrame API failed to initialize."));
      }
    };

    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error("Could not load the YouTube player script."));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface LessonPlayerClientProps {
  userId: string;
  topicTitle: string;
  initialLesson: Lesson;
  prevLesson: Pick<Lesson, "id" | "title"> | null;
  nextLesson: Pick<Lesson, "id" | "title"> | null;
}

export function LessonPlayerClient({
  userId,
  topicTitle,
  initialLesson,
  prevLesson,
  nextLesson,
}: LessonPlayerClientProps) {
  const [lesson, setLesson] = useState<Lesson>(initialLesson);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingDone, setSavingDone] = useState(false);
  const [autoTickedNotice, setAutoTickedNotice] = useState(false);
  const [lastSavedPos, setLastSavedPos] = useState<number>(
    initialLesson.last_position_seconds ?? 0
  );

  const videoId = extractYouTubeVideoId(lesson.video_url);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const lessonDoneRef = useRef<boolean>(initialLesson.done);
  const lastPersistedPosRef = useRef<number>(
    initialLesson.last_position_seconds ?? 0
  );
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    lessonDoneRef.current = lesson.done;
  }, [lesson.done]);

  const initialResumeSeconds = (() => {
    const pos = Math.max(0, Math.floor(initialLesson.last_position_seconds ?? 0));
    if (
      initialLesson.duration_seconds &&
      pos >= initialLesson.duration_seconds - 5
    ) {
      return 0;
    }
    return pos;
  })();

  const safeExternalUrl = (() => {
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

  const savePosition = useCallback(
    async (seconds: number, force = false) => {
      const rounded = Math.max(0, Math.floor(seconds));
      if (!force && Math.abs(rounded - lastPersistedPosRef.current) < 5) {
        return;
      }
      lastPersistedPosRef.current = rounded;
      setLastSavedPos(rounded);

      const supabase = createClient();
      await supabase
        .from("lessons")
        .update({ last_position_seconds: rounded })
        .eq("id", lesson.id);
    },
    [lesson.id]
  );

  const markLessonDone = useCallback(
    async (nextDone: boolean, fromAutoTick = false) => {
      setActionError(null);
      setSavingDone(true);
      const doneAt = nextDone ? new Date().toISOString() : null;
      const previous = lesson;

      setLesson((prev) => ({ ...prev, done: nextDone, done_at: doneAt }));
      lessonDoneRef.current = nextDone;

      try {
        const supabase = createClient();
        const { error: updateErr } = await supabase
          .from("lessons")
          .update({ done: nextDone, done_at: doneAt })
          .eq("id", lesson.id);

        if (updateErr) throw updateErr;

        if (nextDone) {
          const todayStr = getLocalDateString();
          const { error: logErr } = await supabase.from("study_log").insert({
            user_id: userId,
            lesson_id: lesson.id,
            studied_on: todayStr,
            action: "completed",
          });
          if (logErr) throw logErr;

          if (fromAutoTick) {
            setAutoTickedNotice(true);
          }
        } else {
          setAutoTickedNotice(false);
        }
      } catch (err) {
        setLesson(previous);
        lessonDoneRef.current = previous.done;
        setActionError(
          err instanceof Error
            ? err.message
            : "Could not update lesson completion."
        );
      } finally {
        setSavingDone(false);
      }
    },
    [lesson, userId]
  );

  useEffect(() => {
    if (!videoId || !playerContainerRef.current) return;

    let cancelled = false;

    const clearTimer = () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const startTimer = () => {
      clearTimer();
      intervalRef.current = window.setInterval(() => {
        const player = playerRef.current;
        if (!player) return;
        try {
          const current = player.getCurrentTime();
          if (Number.isFinite(current) && current >= 0) {
            void savePosition(current);
          }
        } catch {
          // Ignore transient player state errors
        }
      }, 10000);
    };

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !playerContainerRef.current) return;

        const playerVars: Record<string, number | string> = {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        };
        if (initialResumeSeconds > 0) {
          playerVars.start = initialResumeSeconds;
        }

        const player = new YT.Player(playerContainerRef.current, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars,
          events: {
            onReady: () => {
              if (!cancelled) setPlayerReady(true);
            },
            onStateChange: (event) => {
              if (cancelled) return;
              if (event.data === YT.PlayerState.PLAYING) {
                startTimer();
              } else if (event.data === YT.PlayerState.PAUSED) {
                clearTimer();
                try {
                  const current = event.target.getCurrentTime();
                  if (Number.isFinite(current)) {
                    void savePosition(current, true);
                  }
                } catch {
                  // Ignore
                }
              } else if (event.data === YT.PlayerState.ENDED) {
                clearTimer();
                try {
                  const dur = event.target.getDuration();
                  if (Number.isFinite(dur) && dur > 0) {
                    void savePosition(Math.floor(dur), true);
                  }
                } catch {
                  // Ignore
                }
                if (!lessonDoneRef.current) {
                  void markLessonDone(true, true);
                }
              }
            },
            onError: (event) => {
              if (cancelled) return;
              setPlayerReady(true);
              if (event.data === 101 || event.data === 150) {
                setPlayerError(
                  "The video owner disabled embedded playback. Use the link below to watch on YouTube."
                );
              } else if (event.data === 100) {
                setPlayerError(
                  "This video was removed or is marked private on YouTube."
                );
              } else {
                setPlayerError(
                  "Could not play this video inside the site. Try opening it on YouTube."
                );
              }
            },
          },
        });

        playerRef.current = player;
      })
      .catch((err) => {
        if (cancelled) return;
        setPlayerError(
          err instanceof Error
            ? err.message
            : "Could not load the embedded YouTube player."
        );
      });

    const handlePageHide = () => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const current = player.getCurrentTime();
        if (Number.isFinite(current) && current > 0) {
          void savePosition(current, true);
        }
      } catch {
        // Ignore
      }
    };

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      cancelled = true;
      clearTimer();
      window.removeEventListener("pagehide", handlePageHide);
      if (playerRef.current) {
        try {
          const current = playerRef.current.getCurrentTime();
          if (Number.isFinite(current) && current > 0) {
            void savePosition(current, true);
          }
          playerRef.current.destroy();
        } catch {
          // Ignore teardown errors
        }
        playerRef.current = null;
      }
    };
  }, [videoId, initialResumeSeconds, savePosition, markLessonDone]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/tracker"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium"
          style={{
            backgroundColor: "var(--surface-card)",
            color: "var(--text-primary)",
            border: "1px solid var(--surface-border)",
          }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to tracker</span>
        </Link>

        <span
          className="text-xs font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {topicTitle}
        </span>
      </div>

      <section className="surface-card overflow-hidden p-3 sm:p-5">
        {videoId ? (
          <div
            className="relative aspect-video w-full overflow-hidden rounded-xl"
            style={{ backgroundColor: "#000000" }}
          >
            {!playerReady && !playerError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-white/80">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                <span>Loading YouTube player...</span>
              </div>
            ) : null}

            {playerError ? (
              <div
                role="alert"
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <AlertTriangle
                  className="h-7 w-7"
                  style={{ color: "var(--danger-text)" }}
                  aria-hidden="true"
                />
                <p className="max-w-md">{playerError}</p>
                {safeExternalUrl ? (
                  <a
                    href={safeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-on-accent)",
                    }}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    <span>Open on YouTube</span>
                  </a>
                ) : null}
              </div>
            ) : (
              <div ref={playerContainerRef} className="h-full w-full" />
            )}
          </div>
        ) : (
          <div
            className="rounded-xl p-6 text-center text-sm"
            style={{
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text-secondary)",
              border: "1px dashed var(--surface-border)",
            }}
          >
            <p>
              {safeExternalUrl
                ? "This link is not an embeddable YouTube video."
                : "No video link is attached to this lesson yet."}
            </p>
            {safeExternalUrl ? (
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-on-accent)",
                }}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Open video link</span>
              </a>
            ) : null}
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <h1
              className="break-words text-lg font-bold tracking-tight sm:text-xl"
              style={{ color: "var(--text-primary)" }}
            >
              {lesson.title}
            </h1>
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              {lesson.duration_seconds ? (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDurationCompact(lesson.duration_seconds)}
                </span>
              ) : null}
              {videoId && lastSavedPos > 0 && !lesson.done ? (
                <span>Saved at {formatDurationClock(lastSavedPos)}</span>
              ) : null}
              {safeExternalUrl ? (
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                  style={{ color: "var(--accent-text)" }}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Watch on YouTube</span>
                </a>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void markLessonDone(!lesson.done, false)}
            disabled={savingDone}
            aria-pressed={lesson.done}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
            style={{
              backgroundColor: lesson.done
                ? "var(--success-soft)"
                : "var(--accent)",
              color: lesson.done ? "var(--success)" : "var(--accent-on-accent)",
              border: lesson.done ? "1px solid var(--success)" : "none",
            }}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>
              {savingDone
                ? "Saving..."
                : lesson.done
                ? "Completed"
                : "Mark done"}
            </span>
          </button>
        </div>

        {autoTickedNotice ? (
          <p
            role="status"
            className="mt-3 rounded-xl px-3.5 py-2 text-xs font-medium"
            style={{
              backgroundColor: "var(--success-soft)",
              color: "var(--success)",
            }}
          >
            Video finished — lesson marked complete and logged to your streak.
          </p>
        ) : null}

        {actionError ? (
          <p
            role="alert"
            className="mt-3 rounded-xl px-3.5 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger-text)",
            }}
          >
            {actionError}
          </p>
        ) : null}
      </section>

      {prevLesson || nextLesson ? (
        <nav
          aria-label="Lesson navigation"
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          {prevLesson ? (
            <Link
              href={`/tracker/lessons/${prevLesson.id}`}
              className="surface-card flex min-h-[44px] items-center gap-2 px-4 py-3 text-sm font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{prevLesson.title}</span>
            </Link>
          ) : (
            <div />
          )}

          {nextLesson ? (
            <Link
              href={`/tracker/lessons/${nextLesson.id}`}
              className="surface-card flex min-h-[44px] items-center justify-end gap-2 px-4 py-3 text-right text-sm font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              <span className="truncate">{nextLesson.title}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
