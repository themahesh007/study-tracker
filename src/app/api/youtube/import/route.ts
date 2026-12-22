import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_IMPORTS_PER_USER_PER_DAY,
  MAX_IMPORT_LINES,
  parseYouTubeUrlsBatch,
  type ImportedPlaylistPreview,
  type ImportedVideosPreview,
} from "@/lib/youtube";
import {
  YouTubeImportError,
  fetchPlaylistPreview,
  fetchVideosPreview,
} from "@/lib/youtube-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ImportRequestBody {
  rawUrls?: unknown;
  mode?: unknown;
}

function getUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json(
        { error: "Please sign in to import from YouTube." },
        { status: 401 }
      );
    }

    let body: ImportRequestBody;
    try {
      body = (await request.json()) as ImportRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const rawUrls = typeof body.rawUrls === "string" ? body.rawUrls : "";
    const playlistsOnly = body.mode === "playlists";

    const { items, errors } = parseYouTubeUrlsBatch(rawUrls, {
      playlistsOnly,
      maxLines: MAX_IMPORT_LINES,
    });

    if (errors.length > 0 || items.length === 0) {
      return NextResponse.json(
        {
          error: errors[0] ?? "Paste at least one valid YouTube link.",
          errors,
        },
        { status: 400 }
      );
    }

    // Per-user daily rate limit check via public.import_usage (RLS enforced)
    const today = getUtcDateString();
    const { data: usageRow, error: usageErr } = await supabase
      .from("import_usage")
      .select("count")
      .eq("user_id", user.id)
      .eq("day", today)
      .maybeSingle();

    if (usageErr) {
      return NextResponse.json(
        { error: "Could not verify daily import limit. Please try again." },
        { status: 500 }
      );
    }

    const currentCount = usageRow?.count ?? 0;
    if (currentCount >= MAX_IMPORTS_PER_USER_PER_DAY) {
      return NextResponse.json(
        {
          error: `Daily import limit reached (${MAX_IMPORTS_PER_USER_PER_DAY} imports per day). Try again tomorrow.`,
          code: "RATE_LIMITED",
        },
        { status: 429 }
      );
    }

    // Deduplicate playlist IDs inside the same request so we don't waste API quota
    const seenPlaylists = new Set<string>();
    const playlistIds: string[] = [];
    const videoIds: string[] = [];

    for (const item of items) {
      if (item.kind === "playlist") {
        if (!seenPlaylists.has(item.playlistId)) {
          seenPlaylists.add(item.playlistId);
          playlistIds.push(item.playlistId);
        }
      } else {
        videoIds.push(item.videoId);
      }
    }

    // Increment daily usage before calling external API (prevents quota hammering)
    const nextCount = currentCount + 1;
    const { error: upsertErr } = await supabase.from("import_usage").upsert(
      {
        user_id: user.id,
        day: today,
        count: nextCount,
      },
      { onConflict: "user_id,day" }
    );

    if (upsertErr) {
      return NextResponse.json(
        { error: "Could not record import usage. Please try again." },
        { status: 500 }
      );
    }

    const playlists: ImportedPlaylistPreview[] = [];
    for (const playlistId of playlistIds) {
      const preview = await fetchPlaylistPreview(playlistId);
      playlists.push(preview);
    }

    let videos: ImportedVideosPreview | null = null;
    if (videoIds.length > 0) {
      videos = await fetchVideosPreview(videoIds);
    }

    return NextResponse.json({
      playlists,
      videos,
      remainingDailyImports: Math.max(0, MAX_IMPORTS_PER_USER_PER_DAY - nextCount),
    });
  } catch (err) {
    if (err instanceof YouTubeImportError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "An unexpected error occurred while importing from YouTube." },
      { status: 500 }
    );
  }
}
