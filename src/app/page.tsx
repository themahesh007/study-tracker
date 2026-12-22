import { Check } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { LandingPreviewCard } from "@/components/LandingPreviewCard";

interface LandingPageProps {
  searchParams: Promise<{ error?: string }>;
}

const FEATURES = [
  "Organize topics and lessons with YouTube links",
  "Track progress with tick boxes and progress bars",
  "Keep a 7-day study strip and streak",
  "Sign in with Google and sync on every device",
] as const;

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const params = await searchParams;
  const authError = params.error === "auth_failed";

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader showSignIn />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 lg:py-16">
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

        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          {/* Left: Hero copy, checklist, and primary CTA */}
          <section className="space-y-6">
            <h1
              className="text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl"
              style={{ color: "var(--text-primary)" }}
            >
              Study smarter.{" "}
              <span style={{ color: "var(--accent-text)" }}>
                Remember longer.
              </span>
            </h1>

            <p
              className="max-w-lg text-base leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              A calm, focused tracker for your topics, video lessons, and daily
              study streak—ready on your phone and laptop.
            </p>

            <ul className="space-y-3" aria-label="Features">
              {FEATURES.map((feature) => (
                <li
                  key={feature}
                  className="flex items-start gap-2.5 text-sm sm:text-base"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Check
                    className="mt-0.5 h-5 w-5 shrink-0"
                    style={{ color: "var(--success)" }}
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2">
              <GoogleSignInButton />
            </div>
          </section>

          {/* Right (below on mobile): Static example preview card */}
          <section>
            <LandingPreviewCard />
          </section>
        </div>
      </main>

      <footer className="px-4 py-6 text-center sm:px-6">
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          © 2026 Study Tracker
        </p>
      </footer>
    </div>
  );
}
