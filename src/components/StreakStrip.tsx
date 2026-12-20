"use client";

import { useMemo } from "react";
import { Flame } from "lucide-react";
import { computeLast7Days, computeStreak } from "@/lib/streak";

interface StreakStripProps {
  studiedDates: string[];
}

export function StreakStrip({ studiedDates }: StreakStripProps) {
  const { days, streak } = useMemo(() => {
    return {
      days: computeLast7Days(studiedDates),
      streak: computeStreak(studiedDates),
    };
  }, [studiedDates]);

  return (
    <div
      className="flex flex-col gap-3 rounded-xl p-3.5 sm:flex-row sm:items-center sm:justify-between"
      style={{
        backgroundColor: "var(--surface-subtle)",
        border: "1px solid var(--surface-border)",
      }}
    >
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor:
              streak > 0 ? "var(--accent-soft)" : "var(--surface-card-solid)",
            color: streak > 0 ? "var(--accent-text)" : "var(--text-muted)",
            border: "1px solid var(--surface-border)",
          }}
        >
          <Flame className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p
            className="text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            {streak} {streak === 1 ? "day" : "days"} streak
          </p>
          <p
            className="text-xs"
            style={{ color: "var(--text-secondary)" }}
          >
            Last 7 days
          </p>
        </div>
      </div>

      <div
        className="grid grid-cols-7 gap-1.5"
        role="list"
        aria-label="Last 7 days study activity"
      >
        {days.map((day) => (
          <div
            key={day.date}
            role="listitem"
            aria-label={day.fullLabel}
            title={day.fullLabel}
            className="flex min-h-[44px] min-w-[38px] flex-col items-center justify-center rounded-lg px-1 py-1 text-center"
            style={{
              backgroundColor: day.studied
                ? "var(--accent)"
                : "var(--surface-card-solid)",
              color: day.studied
                ? "var(--accent-on-accent)"
                : "var(--text-secondary)",
              border: day.isToday
                ? `2px solid ${
                    day.studied ? "var(--text-primary)" : "var(--accent)"
                  }`
                : "1px solid var(--surface-border)",
            }}
          >
            <span className="text-[10px] font-medium leading-none opacity-85">
              {day.dayLetter}
            </span>
            <span className="mt-1 text-xs font-semibold leading-none">
              {day.dayNumber}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
