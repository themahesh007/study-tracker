export const MAX_PLAYLIST_VIDEOS = 200;
export const MAX_IMPORT_LINES = 20;
export const MAX_IMPORTS_PER_USER_PER_DAY = 20;
export const YOUTUBE_PAGE_SIZE = 50;

const ALLOWED_HOSTNAMES = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export type ParsedYouTubeUrl =
  | {
      kind: "playlist";
      playlistId: string;
      canonicalUrl: string;
    }
  | {
      kind: "video";
      videoId: string;
      canonicalUrl: string;
    };

export interface ImportedLessonPreview {
  videoId: string;
  title: string;
  video_url: string;
  duration_seconds: number | null;
  position: number;
}

export interface ImportedPlaylistPreview {
  kind: "playlist";
  playlistId: string;
  title: string;
  totalDurationSeconds: number;
  skippedCount: number;
  truncated: boolean;
  lessons: ImportedLessonPreview[];
}

export interface ImportedVideosPreview {
  kind: "videos";
  totalDurationSeconds: number;
  skippedCount: number;
  lessons: ImportedLessonPreview[];
  usedOEmbedFallback: boolean;
}

export interface YouTubeImportResponse {
  playlists: ImportedPlaylistPreview[];
  videos: ImportedVideosPreview | null;
  remainingDailyImports: number;
}

export function isAllowedYouTubeHost(hostname: string): boolean {
  return ALLOWED_HOSTNAMES.has(hostname.toLowerCase());
}

export function canonicalVideoUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function canonicalPlaylistUrl(playlistId: string): string {
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

export function parseYouTubeUrl(raw: string): {
  parsed: ParsedYouTubeUrl | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { parsed: null, error: "URL cannot be empty." };
  }
  if (trimmed.length > 500) {
    return { parsed: null, error: "URL is too long (max 500 characters)." };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return {
      parsed: null,
      error: "Please enter a valid YouTube URL starting with https://.",
    };
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return {
      parsed: null,
      error: "Only http:// or https:// YouTube links are allowed.",
    };
  }

  if (!isAllowedYouTubeHost(url.hostname)) {
    return {
      parsed: null,
      error: "Only youtube.com and youtu.be links are supported.",
    };
  }

  const host = url.hostname.toLowerCase();
  const listParam = url.searchParams.get("list")?.trim() ?? "";

  // Explicit playlist page or URL containing a valid playlist ID on youtube.com/playlist
  if (host !== "youtu.be" && url.pathname === "/playlist") {
    if (!listParam || !PLAYLIST_ID_RE.test(listParam)) {
      return {
        parsed: null,
        error: "Invalid YouTube playlist URL (missing or malformed list ID).",
      };
    }
    return {
      parsed: {
        kind: "playlist",
        playlistId: listParam,
        canonicalUrl: canonicalPlaylistUrl(listParam),
      },
      error: null,
    };
  }

  // Watch URL with a list parameter -> treat as playlist if user passed a playlist link
  if (listParam && PLAYLIST_ID_RE.test(listParam)) {
    return {
      parsed: {
        kind: "playlist",
        playlistId: listParam,
        canonicalUrl: canonicalPlaylistUrl(listParam),
      },
      error: null,
    };
  }

  const videoId = extractVideoIdFromUrl(url);
  if (videoId) {
    return {
      parsed: {
        kind: "video",
        videoId,
        canonicalUrl: canonicalVideoUrl(videoId),
      },
      error: null,
    };
  }

  return {
    parsed: null,
    error: "Could not find a YouTube video or playlist ID in this URL.",
  };
}

export function extractVideoIdFromUrl(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (!isAllowedYouTubeHost(host)) return null;

  if (host === "youtu.be") {
    const id = url.pathname.replace(/^\/+/, "").split("/")[0] ?? "";
    return VIDEO_ID_RE.test(id) ? id : null;
  }

  if (url.pathname === "/watch") {
    const v = url.searchParams.get("v")?.trim() ?? "";
    return VIDEO_ID_RE.test(v) ? v : null;
  }

  const pathMatch = url.pathname.match(
    /^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/
  );
  if (pathMatch && VIDEO_ID_RE.test(pathMatch[1])) {
    return pathMatch[1];
  }

  return null;
}

export function extractYouTubeVideoId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return extractVideoIdFromUrl(url);
  } catch {
    return null;
  }
}

export function parseYouTubeUrlsBatch(
  rawLines: string,
  options?: { playlistsOnly?: boolean; maxLines?: number }
): {
  items: ParsedYouTubeUrl[];
  errors: string[];
} {
  const maxLines = options?.maxLines ?? MAX_IMPORT_LINES;
  const lines = rawLines
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return {
      items: [],
      errors: ["Paste at least one YouTube link."],
    };
  }

  if (lines.length > maxLines) {
    return {
      items: [],
      errors: [`You can paste up to ${maxLines} links at once.`],
    };
  }

  const items: ParsedYouTubeUrl[] = [];
  const errors: string[] = [];

  lines.forEach((line, index) => {
    const { parsed, error } = parseYouTubeUrl(line);
    if (error || !parsed) {
      errors.push(`Line ${index + 1}: ${error ?? "Invalid YouTube link."}`);
      return;
    }
    if (options?.playlistsOnly && parsed.kind !== "playlist") {
      errors.push(
        `Line ${index + 1}: Please paste a YouTube playlist URL (containing list=...).`
      );
      return;
    }
    items.push(parsed);
  });

  return { items, errors };
}

/**
 * Parses YouTube ISO 8601 duration strings like "PT1H2M3S", "PT15M", "P1DT2H3M4S".
 * Returns null if the string cannot be parsed.
 */
export function parseIsoDurationToSeconds(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== "string") return null;
  const match = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!match) return null;

  const days = match[1] ? Number.parseInt(match[1], 10) : 0;
  const hours = match[2] ? Number.parseInt(match[2], 10) : 0;
  const minutes = match[3] ? Number.parseInt(match[3], 10) : 0;
  const seconds = match[4] ? Number.parseInt(match[4], 10) : 0;

  if (
    !match[1] &&
    !match[2] &&
    !match[3] &&
    !match[4]
  ) {
    return null;
  }

  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total >= 0 ? total : null;
}

/**
 * Formats seconds into a concise human-readable duration string (e.g. "1h 23m", "14m", "45s").
 */
export function formatDurationCompact(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "0m";
  }
  const rounded = Math.round(totalSeconds);
  if (rounded === 0) return "0m";
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return `${seconds}s`;
}

/**
 * Formats seconds as a clock timestamp (e.g. "1:02:03" or "04:15").
 */
export function formatDurationClock(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "0:00";
  }
  const rounded = Math.round(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const ss = String(seconds).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${ss}`;
  }
  return `${minutes}:${ss}`;
}

export function sumDurations(
  items: Array<{ duration_seconds: number | null | undefined }>
): number {
  let total = 0;
  for (const item of items) {
    if (
      typeof item.duration_seconds === "number" &&
      Number.isFinite(item.duration_seconds) &&
      item.duration_seconds > 0
    ) {
      total += item.duration_seconds;
    }
  }
  return total;
}

export interface TimeProgress {
  watchedSeconds: number;
  totalSeconds: number;
  percent: number;
  hasDurationData: boolean;
}

/**
 * Computes watched time vs total time across lessons that have duration_seconds.
 * Completed lessons count their full duration; in-progress lessons count
 * last_position_seconds clamped to [0, duration_seconds].
 */
export function computeTimeProgress(
  lessons: Array<{
    done: boolean;
    duration_seconds?: number | null;
    last_position_seconds?: number | null;
  }>
): TimeProgress {
  let totalSeconds = 0;
  let watchedSeconds = 0;

  for (const lesson of lessons) {
    const dur = lesson.duration_seconds;
    if (typeof dur !== "number" || !Number.isFinite(dur) || dur <= 0) {
      continue;
    }
    totalSeconds += dur;
    if (lesson.done) {
      watchedSeconds += dur;
    } else {
      const pos =
        typeof lesson.last_position_seconds === "number" &&
        Number.isFinite(lesson.last_position_seconds)
          ? lesson.last_position_seconds
          : 0;
      watchedSeconds += Math.min(Math.max(0, pos), dur);
    }
  }

  if (totalSeconds === 0) {
    return {
      watchedSeconds: 0,
      totalSeconds: 0,
      percent: 0,
      hasDurationData: false,
    };
  }

  const percent = Math.min(100, Math.round((watchedSeconds / totalSeconds) * 100));
  return {
    watchedSeconds,
    totalSeconds,
    percent,
    hasDurationData: true,
  };
}
