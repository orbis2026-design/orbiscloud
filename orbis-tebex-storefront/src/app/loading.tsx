export default function Loading() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-bg">
      <div className="flex flex-col items-center gap-3">
        <img src="/ui/transition.svg" alt="Loading" className="h-12 w-12 animate-spin opacity-90" />
        <div className="text-sm text-white/70">Loading…</div>
      </div>
    </div>
  );
}
