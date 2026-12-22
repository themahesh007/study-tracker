import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { LessonPlayerClient } from "@/components/LessonPlayerClient";
import type { Lesson, Subject } from "@/lib/types";

export const dynamic = "force-dynamic";

interface LessonPageProps {
  params: Promise<{ id: string }>;
}

export default async function LessonPage({ params }: LessonPageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  let lesson: Lesson | null = null;
  let subject: Subject | null = null;
  let prevLesson: Pick<Lesson, "id" | "title"> | null = null;
  let nextLesson: Pick<Lesson, "id" | "title"> | null = null;
  let loadError: string | null = null;

  try {
    const { data: lessonData, error: lessonErr } = await supabase
      .from("lessons")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (lessonErr) throw lessonErr;
    if (!lessonData) {
      loadError = "Lesson not found or you do not have access to it.";
    } else {
      lesson = lessonData as Lesson;

      const [subjRes, siblingsRes] = await Promise.all([
        supabase
          .from("subjects")
          .select("*")
          .eq("id", lesson.subject_id)
          .maybeSingle(),
        supabase
          .from("lessons")
          .select("id, title, position, created_at")
          .eq("subject_id", lesson.subject_id)
          .order("position", { ascending: true })
          .order("created_at", { ascending: true }),
      ]);

      if (subjRes.error) throw subjRes.error;
      if (siblingsRes.error) throw siblingsRes.error;

      subject = (subjRes.data as Subject) ?? null;
      const siblings = (siblingsRes.data ?? []) as Array<
        Pick<Lesson, "id" | "title">
      >;
      const idx = siblings.findIndex((s) => s.id === lesson!.id);
      if (idx > 0) prevLesson = { id: siblings[idx - 1].id, title: siblings[idx - 1].title };
      if (idx >= 0 && idx < siblings.length - 1) {
        nextLesson = { id: siblings[idx + 1].id, title: siblings[idx + 1].title };
      }
    }
  } catch (err) {
    loadError =
      err instanceof Error ? err.message : "Could not load this lesson.";
  }

  return (
    <div className="min-h-screen pb-16">
      <AppHeader userEmail={user.email ?? "Signed in"} />

      <main className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        {loadError || !lesson ? (
          <section
            role="alert"
            className="surface-card space-y-3 p-6 text-sm"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger-text)",
            }}
          >
            <h1 className="text-base font-semibold">Unable to open lesson</h1>
            <p>{loadError ?? "Lesson not found."}</p>
            <Link
              href="/tracker"
              className="inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-medium"
              style={{
                backgroundColor: "var(--surface-card-solid)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              Back to tracker
            </Link>
          </section>
        ) : (
          <LessonPlayerClient
            userId={user.id}
            topicTitle={subject?.title ?? "Study Tracker"}
            initialLesson={lesson}
            prevLesson={prevLesson}
            nextLesson={nextLesson}
          />
        )}
      </main>
    </div>
  );
}
