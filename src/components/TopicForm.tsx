"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { MAX_TOPIC_TITLE, validateTitle } from "@/lib/validation";

interface TopicFormProps {
  onSubmit: (title: string) => Promise<void>;
  placeholder?: string;
  submitLabel?: string;
  disabled?: boolean;
}

export function TopicForm({
  onSubmit,
  placeholder = "Add a topic (e.g. Python, DSA, Agentic AI)",
  submitLabel = "Add topic",
  disabled = false,
}: TopicFormProps) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateTitle(title, MAX_TOPIC_TITLE);
    if (check.error) {
      setError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(check.value);
      setTitle("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save topic. Try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="new-topic-input" className="sr-only">
          Topic title
        </label>
        <input
          id="new-topic-input"
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          maxLength={MAX_TOPIC_TITLE}
          disabled={disabled || submitting}
          className="min-h-[44px] flex-1 rounded-xl px-3.5 text-sm outline-none disabled:opacity-60"
          style={{
            backgroundColor: "var(--surface-card-solid)",
            color: "var(--text-primary)",
            border: "1px solid var(--surface-border)",
          }}
        />
        <button
          type="submit"
          disabled={disabled || submitting}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-on-accent)",
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? "Adding..." : submitLabel}</span>
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="text-sm"
          style={{ color: "var(--danger-text)" }}
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
