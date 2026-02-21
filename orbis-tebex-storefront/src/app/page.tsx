import { GradientText } from "@/components/gradient-text";
import { RankGrid } from "@/components/rank-grid";
import { getSiteConfig } from "@/lib/site-config";

export default async function HomePage() {
  const cfg = await getSiteConfig();

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-white/10 bg-card p-8 shadow-soft">
        <div className="space-y-3">
          <div className="text-sm text-white/60">{cfg.home.kicker}</div>
          <h1 className="text-3xl font-semibold tracking-tight">
            <GradientText>{cfg.brand.name}</GradientText>
            <span className="text-white/70"> {cfg.brand.storeSuffix}</span>
          </h1>
          <p className="max-w-2xl text-white/70">{cfg.home.subtitle}</p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3 text-sm text-white/70">
          {cfg.home.badges.map((b) => (
            <span key={b} className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              {b}
            </span>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white/90">{cfg.ranks.sectionTitle}</h2>
        <RankGrid />
      </section>

      <section className="rounded-3xl border border-white/10 bg-card p-6">
        <h3 className="text-base font-semibold">{cfg.nextUp.title}</h3>
        <p className="mt-2 text-sm text-white/70">{cfg.nextUp.body}</p>
      </section>
    </div>
  );
}
