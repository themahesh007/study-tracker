interface ProgressBarProps {
  completed: number;
  total: number;
  label: string;
  valueText?: string;
  percentOverride?: number;
}

export function ProgressBar({
  completed,
  total,
  label,
  valueText,
  percentOverride,
}: ProgressBarProps) {
  const computedPercent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const percent =
    typeof percentOverride === "number"
      ? Math.min(100, Math.max(0, Math.round(percentOverride)))
      : computedPercent;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={valueText ?? `${percent}% complete`}
      className="h-1 w-full overflow-hidden rounded-full"
      style={{ backgroundColor: "var(--surface-border)" }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-200 ease-out"
        style={{
          width: `${percent}%`,
          backgroundColor: "var(--accent)",
        }}
      />
    </div>
  );
}
