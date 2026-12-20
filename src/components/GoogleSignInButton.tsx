"use client";

import { useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function GoogleSignInButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setError(null);

    if (!isSupabaseConfigured()) {
      setError(
        "Supabase environment variables are not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
        },
      });

      if (authError) {
        setError(authError.message);
        setLoading(false);
      }
    } catch {
      setError("Could not start Google sign-in. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={handleSignIn}
        disabled={loading}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-3 rounded-xl px-5 py-3 text-sm font-semibold shadow-sm transition-transform disabled:opacity-60 sm:w-auto"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-on-accent)",
        }}
      >
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="currentColor"
        >
          <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z" />
        </svg>
        <span>{loading ? "Redirecting to Google..." : "Try with Google"}</span>
      </button>

      {error ? (
        <p
          role="alert"
          className="rounded-xl px-3.5 py-2.5 text-sm"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger-text)",
          }}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

