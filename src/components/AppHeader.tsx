"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, LogOut, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface AppHeaderProps {
  userEmail?: string | null;
}

export function AppHeader({ userEmail }: AppHeaderProps) {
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
      <div className="glass-chrome mx-auto flex max-w-4xl items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-on-accent)",
            }}
          >
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span
              className="block truncate text-base font-semibold tracking-tight"
              style={{ color: "var(--text-primary)" }}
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
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "light" ? "Switch to dark mode" : "Switch to light mode"
            }
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl px-3 text-sm font-medium transition-transform"
            style={{
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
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
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-sm font-medium disabled:opacity-60"
              style={{
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {signingOut ? "Signing out..." : "Sign out"}
              </span>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

