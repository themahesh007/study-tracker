export default function TrackerLoading() {
  return (
    <div className="min-h-screen px-4 pt-6 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <div
          className="surface-card h-16 animate-pulse"
          aria-label="Loading header"
        />
        <div
          className="surface-card h-40 animate-pulse"
          aria-label="Loading tracker"
        />
      </div>
    </div>
  );
}

