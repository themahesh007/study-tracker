import {
  MAX_PLAYLIST_VIDEOS,
  YOUTUBE_PAGE_SIZE,
  canonicalVideoUrl,
  parseIsoDurationToSeconds,
  sumDurations,
  type ImportedLessonPreview,
  type ImportedPlaylistPreview,
  type ImportedVideosPreview,
} from "./youtube";

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";
const YOUTUBE_OEMBED_URL = "https://www.youtube.com/oembed";

const DELETED_OR_PRIVATE_TITLES = new Set([
  "deleted video",
  "private video",
]);

export type YouTubeErrorCode =
  | "API_KEY_MISSING"
  | "INVALID_URL"
  | "NOT_FOUND_OR_PRIVATE"
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR";

export class YouTubeImportError extends Error {
  readonly code: YouTubeErrorCode;
  readonly status: number;

  constructor(message: string, code: YouTubeErrorCode, status: number) {
    super(message);
    this.name = "YouTubeImportError";
    this.code = code;
    this.status = status;
  }
}

export interface FetchOptions {
  apiKey?: string;
  fetchFn?: typeof fetch;
  maxVideos?: number;
}

interface YouTubeApiErrorBody {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

function getApiKey(override?: string): string {
  const key = (override ?? process.env.YOUTUBE_API_KEY ?? "").trim();
  return key;
}

function mapApiError(status: number, body: YouTubeApiErrorBody | null, context: string): YouTubeImportError {
  const reasons = (body?.error?.errors ?? []).map((e) => e.reason ?? "");
  if (
    reasons.includes("quotaExceeded") ||
    reasons.includes("dailyLimitExceeded") ||
    reasons.includes("rateLimitExceeded")
  ) {
    return new YouTubeImportError(
      "YouTube API daily quota exceeded. Please try again tomorrow or paste single video links.",
      "QUOTA_EXCEEDED",
      429
    );
  }

  if (
    status === 404 ||
    reasons.includes("playlistNotFound") ||
    reasons.includes("videoNotFound")
  ) {
    return new YouTubeImportError(
      `This ${context} was not found, deleted, or is private.`,
      "NOT_FOUND_OR_PRIVATE",
      404
    );
  }

  if (status === 403 || reasons.includes("playlistForbidden")) {
    return new YouTubeImportError(
      `This ${context} is private or cannot be accessed via the YouTube API.`,
      "NOT_FOUND_OR_PRIVATE",
      403
    );
  }

  if (status === 400) {
    return new YouTubeImportError(
      `Invalid ${context} link or ID.`,
      "INVALID_URL",
      400
    );
  }

  return new YouTubeImportError(
    `Could not load this ${context} from YouTube (HTTP ${status}).`,
    "UPSTREAM_ERROR",
    502
  );
}

async function fetchJsonOrThrow<T>(
  url: string,
  fetchFn: typeof fetch,
  context: string
): Promise<T> {
  const res = await fetchFn(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!res.ok) {
    let body: YouTubeApiErrorBody | null = null;
    try {
      body = (await res.json()) as YouTubeApiErrorBody;
    } catch {
      body = null;
    }
    throw mapApiError(res.status, body, context);
  }

  return (await res.json()) as T;
}

interface PlaylistsListResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
    };
  }>;
}

interface PlaylistItemsListResponse {
  nextPageToken?: string;
  items?: Array<{
    snippet?: {
      title?: string;
      position?: number;
      resourceId?: {
        videoId?: string;
      };
    };
    contentDetails?: {
      videoId?: string;
    };
    status?: {
      privacyStatus?: string;
    };
  }>;
}

interface VideosListResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
    };
    contentDetails?: {
      duration?: string;
    };
    status?: {
      privacyStatus?: string;
    };
  }>;
}

function isUnavailableTitle(title: string | undefined): boolean {
  if (!title) return true;
  return DELETED_OR_PRIVATE_TITLES.has(title.trim().toLowerCase());
}

async function fetchVideoDetailsMap(
  videoIds: string[],
  apiKey: string,
  fetchFn: typeof fetch
): Promise<Map<string, { title: string; duration_seconds: number | null; privacyStatus: string }>> {
  const map = new Map<
    string,
    { title: string; duration_seconds: number | null; privacyStatus: string }
  >();

  for (let i = 0; i < videoIds.length; i += YOUTUBE_PAGE_SIZE) {
    const chunk = videoIds.slice(i, i + YOUTUBE_PAGE_SIZE);
    const params = new URLSearchParams({
      part: "snippet,contentDetails,status",
      id: chunk.join(","),
      key: apiKey,
    });
    const data = await fetchJsonOrThrow<VideosListResponse>(
      `${YOUTUBE_API_BASE}/videos?${params.toString()}`,
      fetchFn,
      "video"
    );

    for (const item of data.items ?? []) {
      const id = item.id?.trim();
      if (!id) continue;
      const title = (item.snippet?.title ?? "").trim();
      const privacyStatus = item.status?.privacyStatus ?? "public";
      const duration_seconds = parseIsoDurationToSeconds(
        item.contentDetails?.duration
      );
      map.set(id, { title, duration_seconds, privacyStatus });
    }
  }

  return map;
}

/**
 * Fetches a YouTube playlist by ID:
 * - Reads playlist title via playlists.list
 * - Paginates playlistItems.list (50 per page) up to maxVideos (default 200)
 * - Batches videos.list (50 per call) for durations and availability
 * - Skips deleted/private videos and reports skippedCount + truncated flag
 */
export async function fetchPlaylistPreview(
  playlistId: string,
  options?: FetchOptions
): Promise<ImportedPlaylistPreview> {
  const apiKey = getApiKey(options?.apiKey);
  if (!apiKey) {
    throw new YouTubeImportError(
      "YouTube API key is not configured on the server (set YOUTUBE_API_KEY).",
      "API_KEY_MISSING",
      503
    );
  }

  const fetchFn = options?.fetchFn ?? fetch;
  const maxVideos = Math.min(
    Math.max(1, options?.maxVideos ?? MAX_PLAYLIST_VIDEOS),
    MAX_PLAYLIST_VIDEOS
  );

  // 1. Playlist metadata (title)
  const metaParams = new URLSearchParams({
    part: "snippet",
    id: playlistId,
    key: apiKey,
  });
  const meta = await fetchJsonOrThrow<PlaylistsListResponse>(
    `${YOUTUBE_API_BASE}/playlists?${metaParams.toString()}`,
    fetchFn,
    "playlist"
  );

  const playlistItem = meta.items?.[0];
  if (!playlistItem) {
    throw new YouTubeImportError(
      "This playlist was not found, deleted, or is private.",
      "NOT_FOUND_OR_PRIVATE",
      404
    );
  }

  const playlistTitle = (playlistItem.snippet?.title ?? "Untitled Playlist")
    .trim()
    .slice(0, 120);

  // 2. Paginate playlistItems.list (50 per page) up to maxVideos
  const rawItems: Array<{ videoId: string; fallbackTitle: string }> = [];
  let skippedCount = 0;
  let truncated = false;
  let pageToken: string | undefined;

  while (true) {
    const params = new URLSearchParams({
      part: "snippet,contentDetails,status",
      playlistId,
      maxResults: String(YOUTUBE_PAGE_SIZE),
      key: apiKey,
    });
    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const page = await fetchJsonOrThrow<PlaylistItemsListResponse>(
      `${YOUTUBE_API_BASE}/playlistItems?${params.toString()}`,
      fetchFn,
      "playlist"
    );

    const items = page.items ?? [];
    for (const item of items) {
      const privacy = item.status?.privacyStatus;
      const title = item.snippet?.title ?? "";
      const videoId =
        item.contentDetails?.videoId?.trim() ||
        item.snippet?.resourceId?.videoId?.trim() ||
        "";

      if (
        !videoId ||
        privacy === "private" ||
        privacy === "privacyStatusUnspecified" ||
        isUnavailableTitle(title)
      ) {
        skippedCount += 1;
        continue;
      }

      if (rawItems.length >= maxVideos) {
        truncated = true;
        break;
      }

      rawItems.push({ videoId, fallbackTitle: title.trim() });
    }

    if (truncated || !page.nextPageToken) {
      break;
    }

    if (rawItems.length >= maxVideos) {
      // Check conservatively: nextPageToken exists, so there are more items beyond cap
      truncated = true;
      break;
    }

    pageToken = page.nextPageToken;
  }

  // 3. Batch videos.list for durations and final availability check
  const videoIds = rawItems.map((item) => item.videoId);
  const detailsMap =
    videoIds.length > 0
      ? await fetchVideoDetailsMap(videoIds, apiKey, fetchFn)
      : new Map();

  const lessons: ImportedLessonPreview[] = [];
  for (const raw of rawItems) {
    const detail = detailsMap.get(raw.videoId);
    if (!detail || detail.privacyStatus === "private" || isUnavailableTitle(detail.title)) {
      skippedCount += 1;
      continue;
    }

    const title = (detail.title || raw.fallbackTitle || "Untitled Lesson")
      .trim()
      .slice(0, 200);

    lessons.push({
      videoId: raw.videoId,
      title,
      video_url: canonicalVideoUrl(raw.videoId),
      duration_seconds: detail.duration_seconds,
      position: lessons.length,
    });
  }

  return {
    kind: "playlist",
    playlistId,
    title: playlistTitle,
    totalDurationSeconds: sumDurations(lessons),
    skippedCount,
    truncated,
    lessons,
  };
}

async function fetchVideoViaOEmbed(
  videoId: string,
  fetchFn: typeof fetch
): Promise<{ title: string } | null> {
  const targetUrl = canonicalVideoUrl(videoId);
  const params = new URLSearchParams({
    url: targetUrl,
    format: "json",
  });
  const res = await fetchFn(`${YOUTUBE_OEMBED_URL}?${params.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { title?: string };
  const title = (data.title ?? "").trim();
  if (!title || isUnavailableTitle(title)) return null;
  return { title: title.slice(0, 200) };
}

/**
 * Fetches titles and durations for one or more single YouTube video IDs.
 * Uses videos.list when YOUTUBE_API_KEY is configured, and falls back to
 * YouTube oEmbed (title only, duration_seconds: null) if the key is missing
 * or if the Data API quota is exceeded.
 */
export async function fetchVideosPreview(
  videoIds: string[],
  options?: FetchOptions
): Promise<ImportedVideosPreview> {
  const apiKey = getApiKey(options?.apiKey);
  const fetchFn = options?.fetchFn ?? fetch;

  const uniqueOrderedIds: string[] = [];
  const seen = new Set<string>();
  for (const id of videoIds) {
    if (!seen.has(id)) {
      seen.add(id);
      uniqueOrderedIds.push(id);
    }
  }

  let detailsMap: Map<
    string,
    { title: string; duration_seconds: number | null; privacyStatus: string }
  > | null = null;
  let usedOEmbedFallback = false;

  if (apiKey) {
    try {
      detailsMap = await fetchVideoDetailsMap(uniqueOrderedIds, apiKey, fetchFn);
    } catch (err) {
      if (
        err instanceof YouTubeImportError &&
        (err.code === "QUOTA_EXCEEDED" || err.code === "API_KEY_MISSING")
      ) {
        usedOEmbedFallback = true;
      } else {
        throw err;
      }
    }
  } else {
    usedOEmbedFallback = true;
  }

  const lessons: ImportedLessonPreview[] = [];
  let skippedCount = 0;

  for (const videoId of uniqueOrderedIds) {
    if (detailsMap) {
      const detail = detailsMap.get(videoId);
      if (
        !detail ||
        detail.privacyStatus === "private" ||
        isUnavailableTitle(detail.title)
      ) {
        skippedCount += 1;
        continue;
      }
      lessons.push({
        videoId,
        title: detail.title.slice(0, 200),
        video_url: canonicalVideoUrl(videoId),
        duration_seconds: detail.duration_seconds,
        position: lessons.length,
      });
    } else {
      const oembed = await fetchVideoViaOEmbed(videoId, fetchFn);
      if (!oembed) {
        skippedCount += 1;
        continue;
      }
      lessons.push({
        videoId,
        title: oembed.title,
        video_url: canonicalVideoUrl(videoId),
        duration_seconds: null,
        position: lessons.length,
      });
    }
  }

  return {
    kind: "videos",
    totalDurationSeconds: sumDurations(lessons),
    skippedCount,
    lessons,
    usedOEmbedFallback,
  };
}
