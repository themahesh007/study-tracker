import { Flame } from "lucide-react";

const SAMPLE_DAYS = [
  { label: "M", num: "14", studied: true, isToday: false },
  { label: "T", num: "15", studied: true, isToday: false },
  { label: "W", num: "16", studied: false, isToday: false },
  { label: "T", num: "17", studied: true, isToday: false },
  { label: "F", num: "18", studied: true, isToday: false },
  { label: "S", num: "19", studied: true, isToday: false },
  { label: "S", num: "20", studied: true, isToday: true },
] as const;

const SAMPLE_COMPLETED = 14;
const SAMPLE_TOTAL = 20;
const SAMPLE_PERCENT = Math.round((SAMPLE_COMPLETED / SAMPLE_TOTAL) * 100);

export function LandingPreviewCard() {
  return (
    <div
      className="preview-frame w-full p-5 sm:p-6"
      aria-label="Example study dashboard preview with sample data"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2
            className="text-base font-bold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            Weekly Study Strip
          </h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--text-secondary)" }}
          >
            Your progress at a glance
          </p>
        </div>

        <span
          className="inline-flex shrink-0 items-center px-2.5 py-1 text-xs font-semibold"
          style={{
            backgroundColor: "var(--surface-card-solid)",
            color: "var(--accent-text)",
            border: "1px solid var(--surface-border)",
            borderRadius: "var(--radius-full)",
          }}
        >
          Example
        </span>
      </div>

      <div
        className="space-y-5 p-4 sm:p-5"
        style={{
          backgroundColor: "var(--surface-card-solid)",
          border: "1px solid var(--surface-border)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        {/* Streak row */}
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent-text)",
              borderRadius: "var(--radius-md)",
            }}
          >
            <Flame className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p
              className="text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              4 day streak
            </p>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Last 7 days activity
            </p>
          </div>
        </div>

        {/* 7-day study strip */}
        <div
          className="grid grid-cols-7 gap-1.5"
          role="list"
          aria-label="Sample 7-day study strip"
        >
          {SAMPLE_DAYS.map((day) => (
            <div
              key={`${day.label}-${day.num}`}
              role="listitem"
              aria-label={`${day.label} ${day.num}: ${
                day.studied ? "studied" : "rest day"
              }`}
              className="flex min-h-[44px] flex-col items-center justify-center py-1.5 text-center"
              style={{
                backgroundColor: day.studied
                  ? "var(--accent)"
                  : "var(--surface-subtle)",
                color: day.studied
                  ? "var(--accent-on-accent)"
                  : "var(--text-secondary)",
                border: day.isToday
                  ? "2px solid var(--text-primary)"
                  : "1px solid var(--surface-border)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              <span className="text-[11px] font-medium leading-none">
                {day.label}
              </span>
              <span className="mt-1 text-xs font-semibold leading-none">
                {day.num}
              </span>
            </div>
          ))}
        </div>

        {/* Thin solid progress bar (4px) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span style={{ color: "var(--text-secondary)" }}>
              Overall progress
            </span>
            <span style={{ color: "var(--text-primary)" }}>
              {SAMPLE_PERCENT}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Sample overall progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={SAMPLE_PERCENT}
            className="h-1 w-full overflow-hidden"
            style={{
              backgroundColor: "var(--surface-border)",
              borderRadius: "var(--radius-full)",
            }}
          >
            <div
              className="h-full"
              style={{
                width: `${SAMPLE_PERCENT}%`,
                backgroundColor: "var(--accent)",
                borderRadius: "var(--radius-full)",
              }}
            />
          </div>
        </div>
      </div>

      {/* 3 concise stats */}
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div>
          <p
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Streak
          </p>
          <p
            className="mt-0.5 text-sm font-bold"
            style={{ color: "var(--text-primary)" }}
          >
            4 days
          </p>
        </div>
        <div>
          <p
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Lessons Done
          </p>
          <p
            className="mt-0.5 text-sm font-bold"
            style={{ color: "var(--text-primary)" }}
          >
            {SAMPLE_COMPLETED} / {SAMPLE_TOTAL}
          </p>
        </div>
        <div>
          <p
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Active Days
          </p>
          <p
            className="mt-0.5 text-sm font-bold"
            style={{ color: "var(--text-primary)" }}
          >
            6 / 7
          </p>
        </div>
      </div>
    </div>
  );
}
