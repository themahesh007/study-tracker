"use client";

import { useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface GoogleSignInButtonProps {
  label?: string;
  compact?: boolean;
  className?: string;
}

export function GoogleSignInButton({
  label = "Continue with Google",
  compact = false,
  className = "",
}: GoogleSignInButtonProps) {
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

  const buttonClasses = compact
    ? `primary-cta inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap px-3.5 py-2 text-sm font-semibold disabled:opacity-60 sm:px-4 ${className}`
    : `primary-cta inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 px-6 py-3 text-base font-semibold disabled:opacity-60 sm:w-auto ${className}`;

  return (
    <div className={compact ? "inline-flex flex-col items-end" : "space-y-3"}>
      <button
        type="button"
        onClick={handleSignIn}
        disabled={loading}
        className={buttonClasses}
      >
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="currentColor"
        >
          <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z" />
        </svg>
        <span className={compact ? "hidden sm:inline" : ""}>
          {loading ? "Redirecting..." : label}
        </span>
        {compact ? (
          <span className="sm:hidden">{loading ? "..." : "Google"}</span>
        ) : null}
      </button>

      {error && !compact ? (
        <p
          role="alert"
          className="px-3.5 py-2.5 text-sm"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger-text)",
            borderRadius: "var(--radius-md)",
          }}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
