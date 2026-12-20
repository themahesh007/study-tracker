interface ProgressBarProps {
  completed: number;
  total: number;
  label: string;
}

export function ProgressBar({ completed, total, label }: ProgressBarProps) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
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
