import { GradientText } from "@/components/gradient-text";
import { RankGrid } from "@/components/rank-grid";

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-white/10 bg-card p-8 shadow-soft">
        <div className="space-y-3">
          <div className="text-sm text-white/60">Premium. Minimal. Fast checkout.</div>
          <h1 className="text-3xl font-semibold tracking-tight">
            <GradientText>Orbis</GradientText> Store
          </h1>
          <p className="max-w-2xl text-white/70">
            Tebex handles payments. Orbis handles identity and delivery. You get a clean, seamless storefront.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3 text-sm text-white/70">
          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Ranks first</span>
          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Discord-linked delivery</span>
          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Embedded checkout</span>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white/90">Ranks</h2>
        <RankGrid />
      </section>

      <section className="rounded-3xl border border-white/10 bg-card p-6">
        <h3 className="text-base font-semibold">Next up</h3>
        <p className="mt-2 text-sm text-white/70">
          Ranks now auto-map to Tebex packages by name. Next: identity gating via Orbis Cloud and webhook-driven delivery status.
        </p>
      </section>
    </div>
  );
}
