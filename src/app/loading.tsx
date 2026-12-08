export default function Loading() {
  return (
    <div
      className="mx-auto max-w-7xl space-y-5"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="h-32 rounded-2xl nv-shimmer" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-20 rounded-xl nv-shimmer" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="h-80 rounded-xl nv-shimmer" />
        <div className="h-80 rounded-xl nv-shimmer" />
      </div>
      <span className="sr-only">Loading NIVORA…</span>
    </div>
  );
}
