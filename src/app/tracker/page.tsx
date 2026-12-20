import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { TrackerClient } from "@/components/TrackerClient";
import type { Lesson, Subject, Track } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TrackerPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  let track: Track | null = null;
  let subjects: Subject[] = [];
  let lessons: Lesson[] = [];
  let studiedDates: string[] = [];
  let loadError: string | null = null;

  try {
    // Ensure profile row exists
    const displayName =
      typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name.slice(0, 120)
        : null;

    await supabase.from("profiles").upsert(
      {
        id: user.id,
        display_name: displayName,
        mode: "career",
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    // Fetch or create the single default track for Phase 1
    const { data: existingTracks, error: tracksErr } = await supabase
      .from("tracks")
      .select("*")
      .eq("user_id", user.id)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(1);

    if (tracksErr) throw tracksErr;

    if (existingTracks && existingTracks.length > 0) {
      track = existingTracks[0] as Track;
    } else {
      const { data: createdTrack, error: createTrackErr } = await supabase
        .from("tracks")
        .insert({
          user_id: user.id,
          title: "My Study Tracker",
          mode: "career",
          position: 0,
        })
        .select()
        .single();

      if (createTrackErr) throw createTrackErr;
      track = createdTrack as Track;
    }

    const [subjRes, lessonRes, logRes] = await Promise.all([
      supabase
        .from("subjects")
        .select("*")
        .eq("track_id", track.id)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("lessons")
        .select("*")
        .order("position", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("study_log")
        .select("studied_on")
        .eq("user_id", user.id)
        .order("studied_on", { ascending: false }),
    ]);

    if (subjRes.error) throw subjRes.error;
    if (lessonRes.error) throw lessonRes.error;
    if (logRes.error) throw logRes.error;

    subjects = (subjRes.data ?? []) as Subject[];
    lessons = (lessonRes.data ?? []) as Lesson[];
    studiedDates = Array.from(
      new Set((logRes.data ?? []).map((row) => String(row.studied_on)))
    );
  } catch (err) {
    loadError =
      err instanceof Error
        ? err.message
        : "Could not load your study tracker data.";
  }

  return (
    <div className="min-h-screen pb-16">
      <AppHeader userEmail={user.email ?? "Signed in"} />

      <main className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        {loadError || !track ? (
          <section
            role="alert"
            className="surface-card p-6 text-sm"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger-text)",
            }}
          >
            <h1 className="text-base font-semibold">Unable to load tracker</h1>
            <p className="mt-1">{loadError ?? "No default track found."}</p>
          </section>
        ) : (
          <TrackerClient
            userId={user.id}
            track={track}
            initialSubjects={subjects}
            initialLessons={lessons}
            initialStudiedDates={studiedDates}
          />
        )}
      </main>
    </div>
  );
}
