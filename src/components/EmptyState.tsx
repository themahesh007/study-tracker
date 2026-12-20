"use client";

import { useState } from "react";
import { BookOpen, Sparkles } from "lucide-react";

interface EmptyStateProps {
  onLoadStarterTopics: () => Promise<void>;
}

export function EmptyState({ onLoadStarterTopics }: EmptyStateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = async () => {
    setError(null);
    setLoading(true);
    try {
      await onLoadStarterTopics();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load starter topics. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="surface-card p-8 text-center">
      <div
        className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
        style={{
          backgroundColor: "var(--accent-soft)",
          color: "var(--accent-text)",
        }}
      >
        <BookOpen className="h-6 w-6" aria-hidden="true" />
      </div>

      <h2
        className="text-base font-semibold"
        style={{ color: "var(--text-primary)" }}
      >
        No topics yet
      </h2>

      <p
        className="mx-auto mt-1 max-w-sm text-sm"
        style={{ color: "var(--text-secondary)" }}
      >
        Add your own topic above, or load starter topics for Agentic AI, AI
        Engineering, Python, and Java.
      </p>

      <div className="mt-5 flex justify-center">
        <button
          type="button"
          onClick={handleClick}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-on-accent)",
          }}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>{loading ? "Loading..." : "Load starter topics"}</span>
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="mx-auto mt-3 max-w-sm text-sm"
          style={{ color: "var(--danger-text)" }}
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
