import { AppHeader } from "@/components/AppHeader";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { CheckCircle2, Flame, Layers } from "lucide-react";

interface LandingPageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const params = await searchParams;
  const authError = params.error === "auth_failed";

  return (
    <div className="min-h-screen pb-16">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-4 pt-10 sm:px-6 sm:pt-14">
        {authError ? (
          <div
            role="alert"
            className="surface-card mb-6 px-4 py-3 text-sm"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger-text)",
            }}
          >
            Sign-in could not be completed. Please try again.
          </div>
        ) : null}

        <section className="surface-card p-6 sm:p-10">
          <div className="max-w-2xl space-y-5">
            <span
              className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent-text)",
              }}
            >
              Phase 1 · Personal Study Tracker
            </span>

            <h1
              className="text-3xl font-bold tracking-tight sm:text-4xl"
              style={{ color: "var(--text-primary)" }}
            >
              Track your topics, lessons, and daily study streak in one place.
            </h1>

            <p
              className="text-base leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              Organize subjects into ordered lessons with optional video links,
              check off progress as you learn, and keep your 7-day study streak
              synced across your phone and laptop.
            </p>

            <div className="pt-2">
              <GoogleSignInButton />
            </div>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            <div
              className="rounded-xl p-4"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <Layers
                className="mb-2.5 h-5 w-5"
                style={{ color: "var(--accent-text)" }}
                aria-hidden="true"
              />
              <h2
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Topics &amp; Lessons
              </h2>
              <p
                className="mt-1 text-sm"
                style={{ color: "var(--text-secondary)" }}
              >
                Bulk add lessons with links, reorder anytime, and clean up with
                two-tap delete.
              </p>
            </div>

            <div
              className="rounded-xl p-4"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <CheckCircle2
                className="mb-2.5 h-5 w-5"
                style={{ color: "var(--accent-text)" }}
                aria-hidden="true"
              />
              <h2
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Instant Progress
              </h2>
              <p
                className="mt-1 text-sm"
                style={{ color: "var(--text-secondary)" }}
              >
                Per-topic and overall progress bars update immediately as you
                complete lessons.
              </p>
            </div>

            <div
              className="rounded-xl p-4"
              style={{
                backgroundColor: "var(--surface-subtle)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <Flame
                className="mb-2.5 h-5 w-5"
                style={{ color: "var(--accent-text)" }}
                aria-hidden="true"
              />
              <h2
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                7-Day Streak &amp; Backup
              </h2>
              <p
                className="mt-1 text-sm"
                style={{ color: "var(--text-secondary)" }}
              >
                Streaks computed from your study log, plus one-click JSON export
                and import.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

