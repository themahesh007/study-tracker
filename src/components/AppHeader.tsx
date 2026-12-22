"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface AppHeaderProps {
  userEmail?: string | null;
  showSignIn?: boolean;
}

export function AppHeader({ userEmail, showSignIn = false }: AppHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (!isSupabaseConfigured()) return;
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 px-4 pt-3 sm:px-6">
      <div
        className="glass-chrome mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-5"
        style={{ borderRadius: "var(--radius-lg)" }}
      >
        <div className="min-w-0">
          <span
            className="block truncate text-lg font-bold tracking-tight"
            style={{ color: "var(--accent-text)" }}
          >
            Study Tracker
          </span>
          {userEmail ? (
            <span
              className="block truncate text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              {userEmail}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "light" ? "Switch to dark mode" : "Switch to light mode"
            }
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-sm font-medium"
            style={{
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
              borderRadius: "var(--radius-md)",
            }}
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {userEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex min-h-[44px] items-center gap-2 px-3.5 text-sm font-medium disabled:opacity-60"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {signingOut ? "Signing out..." : "Sign out"}
              </span>
            </button>
          ) : showSignIn ? (
            <GoogleSignInButton compact />
          ) : null}
        </div>
      </div>
    </header>
  );
}
