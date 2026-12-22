/**
 * Unit tests for YouTube URL parsing, ISO duration parsing, pagination,
 * 200-video playlist cap, deleted/private video skipping, quota errors,
 * and oEmbed fallback.
 *
 * Usage:
 *   npm run test:youtube
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import ts from "typescript";

function transpileToTemp(srcRelPath, outDir, outName, replaceImports = {}) {
  const fullSrc = path.resolve(process.cwd(), srcRelPath);
  let code = fs.readFileSync(fullSrc, "utf8");
  for (const [from, to] of Object.entries(replaceImports)) {
    code = code.replaceAll(from, to);
  }
  const transpiled = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const outPath = path.join(outDir, outName);
  fs.writeFileSync(outPath, transpiled.outputText, "utf8");
  return pathToFileURL(outPath).href;
}

function makeJsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "study-tracker-yt-test-"));
  try {
    const youtubeUrl = transpileToTemp(
      "src/lib/youtube.ts",
      tempDir,
      "youtube.mjs"
    );
    const youtubeServerUrl = transpileToTemp(
      "src/lib/youtube-server.ts",
      tempDir,
      "youtube-server.mjs",
      { 'from "./youtube"': 'from "./youtube.mjs"' }
    );

    const yt = await import(youtubeUrl);
    const ytServer = await import(youtubeServerUrl);

    let passed = 0;
    const test = async (name, fn) => {
      await fn();
      passed += 1;
      console.log(`  PASS  ${name}`);
    };

    console.log("Running YouTube unit tests...");

    // 1. URL parsing & hostname allowlist
    await test("accepts valid playlist URL", () => {
      const { parsed, error } = yt.parseYouTubeUrl(
        "https://www.youtube.com/playlist?list=PL1234567890abcdef"
      );
      assert.equal(error, null);
      assert.equal(parsed.kind, "playlist");
      assert.equal(parsed.playlistId, "PL1234567890abcdef");
    });

    await test("accepts watch URL with list param as playlist", () => {
      const { parsed, error } = yt.parseYouTubeUrl(
        "https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdef1234567890"
      );
      assert.equal(error, null);
      assert.equal(parsed.kind, "playlist");
      assert.equal(parsed.playlistId, "PLabcdef1234567890");
    });

    await test("accepts single watch, youtu.be, shorts, and embed URLs", () => {
      const cases = [
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "https://youtu.be/dQw4w9WgXcQ",
        "https://youtube.com/shorts/dQw4w9WgXcQ",
        "https://www.youtube.com/embed/dQw4w9WgXcQ?start=30",
      ];
      for (const raw of cases) {
        const { parsed, error } = yt.parseYouTubeUrl(raw);
        assert.equal(error, null, `Failed for ${raw}: ${error}`);
        assert.equal(parsed.kind, "video");
        assert.equal(parsed.videoId, "dQw4w9WgXcQ");
      }
    });

    await test("rejects non-YouTube and spoofed domains", () => {
      const bad = [
        "https://vimeo.com/123456",
        "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
        "https://notyoutube.com/playlist?list=PL1234567890abcdef",
        "javascript:alert(1)",
        "ftp://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "not a url",
      ];
      for (const raw of bad) {
        const { parsed, error } = yt.parseYouTubeUrl(raw);
        assert.equal(parsed, null, `Should reject ${raw}`);
        assert.notEqual(error, null, `Should return error for ${raw}`);
      }
    });

    await test("batch parsing enforces max lines and playlistsOnly", () => {
      const tooMany = Array.from(
        { length: yt.MAX_IMPORT_LINES + 1 },
        (_, i) => `https://youtu.be/dQw4w9WgX${String(i).padStart(2, "0")}`
      ).join("\n");
      const tooManyRes = yt.parseYouTubeUrlsBatch(tooMany);
      assert.equal(tooManyRes.items.length, 0);
      assert.ok(tooManyRes.errors[0].includes("up to"));

      const playlistOnlyRes = yt.parseYouTubeUrlsBatch(
        "https://youtu.be/dQw4w9WgXcQ",
        { playlistsOnly: true }
      );
      assert.equal(playlistOnlyRes.items.length, 0);
      assert.ok(playlistOnlyRes.errors[0].includes("playlist"));
    });

    // 2. ISO duration parsing & formatting
    await test("parses ISO 8601 durations accurately", () => {
      assert.equal(yt.parseIsoDurationToSeconds("PT1H2M3S"), 3723);
      assert.equal(yt.parseIsoDurationToSeconds("PT15M"), 900);
      assert.equal(yt.parseIsoDurationToSeconds("PT45S"), 45);
      assert.equal(yt.parseIsoDurationToSeconds("P1DT2H"), 93600);
      assert.equal(yt.parseIsoDurationToSeconds("invalid"), null);
      assert.equal(yt.formatDurationCompact(3723), "1h 2m");
      assert.equal(yt.formatDurationCompact(900), "15m");
      assert.equal(yt.formatDurationClock(3723), "1:02:03");
      assert.equal(yt.formatDurationClock(65), "1:05");
    });

    // 3. Playlist pagination (50/page) + 200-video cap + skipped deleted/private
    await test("paginates playlistItems.list, skips private/deleted, caps at 200", async () => {
      const totalValid = 215;
      const allIds = Array.from({ length: totalValid }, (_, i) =>
        `vid${String(i).padStart(8, "0")}`
      );
      const playlistItemsCalls = [];
      const videosCalls = [];

      const mockFetch = async (urlStr) => {
        const url = new URL(urlStr);
        if (url.pathname.endsWith("/playlists")) {
          return makeJsonResponse({
            items: [{ id: "PLcaptest12345", snippet: { title: "Python Mastery" } }],
          });
        }
        if (url.pathname.endsWith("/playlistItems")) {
          playlistItemsCalls.push(url.searchParams.get("pageToken") ?? "FIRST");
          assert.equal(url.searchParams.get("maxResults"), "50");

          const pageIndex = url.searchParams.get("pageToken")
            ? Number.parseInt(url.searchParams.get("pageToken"), 10)
            : 0;

          const start = pageIndex * 50;
          const slice = allIds.slice(start, start + 50);
          const items = slice.map((id, idx) => ({
            contentDetails: { videoId: id },
            snippet: { title: `Lesson ${start + idx + 1}`, resourceId: { videoId: id } },
            status: { privacyStatus: "public" },
          }));

          // Inject one deleted and one private video on page 0
          if (pageIndex === 0) {
            items.splice(1, 0, {
              contentDetails: { videoId: "del00000001" },
              snippet: { title: "Deleted video", resourceId: { videoId: "del00000001" } },
              status: { privacyStatus: "privacyStatusUnspecified" },
            });
            items.splice(3, 0, {
              contentDetails: { videoId: "prv00000002" },
              snippet: { title: "Private video", resourceId: { videoId: "prv00000002" } },
              status: { privacyStatus: "private" },
            });
          }

          const hasMore = start + 50 < totalValid;
          return makeJsonResponse({
            items,
            nextPageToken: hasMore ? String(pageIndex + 1) : undefined,
          });
        }
        if (url.pathname.endsWith("/videos")) {
          const ids = (url.searchParams.get("id") ?? "").split(",").filter(Boolean);
          videosCalls.push(ids.length);
          assert.ok(ids.length <= 50, "videos.list batch must be <= 50");
          return makeJsonResponse({
            items: ids.map((id) => ({
              id,
              snippet: { title: `Title for ${id}` },
              contentDetails: { duration: "PT10M" },
              status: { privacyStatus: "public" },
            })),
          });
        }
        throw new Error(`Unexpected URL: ${urlStr}`);
      };

      const preview = await ytServer.fetchPlaylistPreview("PLcaptest12345", {
        apiKey: "fake-key",
        fetchFn: mockFetch,
      });

      assert.equal(preview.title, "Python Mastery");
      assert.equal(preview.lessons.length, 200);
      assert.equal(preview.skippedCount, 2);
      assert.equal(preview.truncated, true);
      assert.equal(preview.totalDurationSeconds, 200 * 600);
      assert.equal(preview.lessons[0].position, 0);
      assert.equal(preview.lessons[199].position, 199);
      assert.deepEqual(playlistItemsCalls, ["FIRST", "1", "2", "3"]);
      assert.deepEqual(videosCalls, [50, 50, 50, 50]);
    });

    // 4. Quota exceeded error mapping
    await test("maps quotaExceeded to QUOTA_EXCEEDED error", async () => {
      const mockFetch = async () =>
        makeJsonResponse(
          {
            error: {
              code: 403,
              errors: [{ reason: "quotaExceeded", message: "Quota exceeded" }],
            },
          },
          403
        );

      await assert.rejects(
        () =>
          ytServer.fetchPlaylistPreview("PLquota1234567", {
            apiKey: "fake-key",
            fetchFn: mockFetch,
          }),
        (err) => err.code === "QUOTA_EXCEEDED" && err.status === 429
      );
    });

    // 5. Missing/private playlist error mapping
    await test("maps empty playlists.list response to NOT_FOUND_OR_PRIVATE", async () => {
      const mockFetch = async () => makeJsonResponse({ items: [] });

      await assert.rejects(
        () =>
          ytServer.fetchPlaylistPreview("PLmissing12345", {
            apiKey: "fake-key",
            fetchFn: mockFetch,
          }),
        (err) => err.code === "NOT_FOUND_OR_PRIVATE" && err.status === 404
      );
    });

    // 6. Single video oEmbed fallback when API key missing
    await test("falls back to oEmbed for single videos when API key is empty", async () => {
      const mockFetch = async (urlStr) => {
        assert.ok(urlStr.startsWith("https://www.youtube.com/oembed?"));
        return makeJsonResponse({ title: "Fallback Video Title" });
      };

      const res = await ytServer.fetchVideosPreview(["dQw4w9WgXcQ"], {
        apiKey: "",
        fetchFn: mockFetch,
      });

      assert.equal(res.usedOEmbedFallback, true);
      assert.equal(res.lessons.length, 1);
      assert.equal(res.lessons[0].title, "Fallback Video Title");
      assert.equal(res.lessons[0].duration_seconds, null);
    });

    // 7. Time-based progress calculation
    await test("computes watched vs total time progress accurately", () => {
      const noDur = yt.computeTimeProgress([
        { done: true, duration_seconds: null, last_position_seconds: 0 },
      ]);
      assert.equal(noDur.hasDurationData, false);

      const withDur = yt.computeTimeProgress([
        { done: true, duration_seconds: 600, last_position_seconds: 0 },
        { done: false, duration_seconds: 600, last_position_seconds: 300 },
        { done: false, duration_seconds: 600, last_position_seconds: 9999 }, // clamped
        { done: true, duration_seconds: null, last_position_seconds: 0 }, // ignored
      ]);
      assert.equal(withDur.hasDurationData, true);
      assert.equal(withDur.totalSeconds, 1800);
      assert.equal(withDur.watchedSeconds, 1500);
      assert.equal(withDur.percent, 83);
    });

    console.log(`\nPASS: ${passed} YouTube unit tests passed.`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
