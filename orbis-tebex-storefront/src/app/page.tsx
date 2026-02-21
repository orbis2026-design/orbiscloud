import { GradientText } from "@/components/gradient-text";
import { RouteLoaderLink } from "@/components/route-loading";
import { ServerBar } from "@/components/server-bar";
import { ShopGrid } from "@/components/shop-grid";
import { getSiteConfig } from "@/lib/site-config";

function CategoryLink({ href, title, desc, icon }: { href: string; title: string; desc: string; icon: string }) {
  return (
    <RouteLoaderLink
      href={href}
      className="group rounded-3xl border border-white/10 bg-card p-6 transition hover:border-white/15 hover:bg-white/5"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-black/20 text-lg">
            {icon}
          </div>
          <div>
            <div className="text-base font-semibold text-white/90">{title}</div>
            <div className="mt-1 text-sm text-white/65">{desc}</div>
          </div>
        </div>
        <div className="text-white/45 transition group-hover:text-white/70">→</div>
      </div>
    </RouteLoaderLink>
  );
}

export default async function HomePage() {
  const cfg = await getSiteConfig();
  const header = (cfg as any)?.header ?? {};

  return (
    <div className="space-y-10">
      <section className="rounded-3xl border border-white/10 bg-card p-8 shadow-soft">
        <div className="space-y-3">
          <div className="text-sm text-white/60">{cfg.home.kicker}</div>
          <h1 className="text-3xl font-semibold tracking-tight">
            <GradientText>{cfg.brand.name}</GradientText>
            <span className="text-white/70"> {cfg.brand.storeSuffix}</span>
          </h1>
          <p className="max-w-2xl text-white/70">{cfg.home.subtitle}</p>

          <div className="flex flex-wrap gap-3 pt-2">
            <RouteLoaderLink
              href="/shop"
              className="inline-flex h-10 items-center rounded-full border border-white/10 bg-white/10 px-4 text-sm font-semibold text-white hover:border-white/15"
            >
              Open store
            </RouteLoaderLink>
            <RouteLoaderLink
              href="/link"
              className="inline-flex h-10 items-center rounded-full border border-white/10 bg-black/10 px-4 text-sm font-semibold text-white/85 hover:text-white hover:border-white/15"
            >
              Link account
            </RouteLoaderLink>
          </div>
        </div>

        {header?.enabled !== false && header?.serverIp ? (
          <div className="mt-6">
            <ServerBar
              label={String(header.serverLabel ?? "Server Address")}
              ip={String(header.serverIp ?? "play.orbis.net")}
              copyLabel={String(header.copyLabel ?? "Copy")}
              discordUrl={header.discordUrl ? String(header.discordUrl) : undefined}
              discordLabel={header.discordLabel ? String(header.discordLabel) : undefined}
              howToJoinUrl={header.howToJoinUrl ? String(header.howToJoinUrl) : undefined}
              howToJoinLabel={header.howToJoinLabel ? String(header.howToJoinLabel) : undefined}
            />
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3 text-sm text-white/70">
          {cfg.home.badges.map((b) => (
            <span key={b} className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              {b}
            </span>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white/90">Browse</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <CategoryLink href="/ranks" icon="☁️" title="Ranks" desc="Five tiers. Minimal perks. Cosmetics optional." />
          <CategoryLink href="/crates" icon="🎁" title="Crates" desc="Three core crates plus weekly and monthly." />
          <CategoryLink href="/battle-pass" icon="🗺️" title="Battle Pass" desc="Season progression with cosmetic rewards." />
          <CategoryLink href="/orbs" icon="✦" title="Orbs" desc="Network currency top-ups for cosmetics and passes." />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-lg font-semibold text-white/90">Featured</h2>
          <RouteLoaderLink href="/shop" className="text-sm text-white/60 hover:text-white">
            View all →
          </RouteLoaderLink>
        </div>
        <ShopGrid
          onlyItemKeys={["rank_cirrus", "crate_weekly", "battle_pass"]}
          hideControls
          hideNote
          compactCards
          showBundles={false}
        />
      </section>

      <section className="rounded-3xl border border-white/10 bg-card p-6">
        <h3 className="text-base font-semibold">{cfg.nextUp.title}</h3>
        <p className="mt-2 text-sm text-white/70">{cfg.nextUp.body}</p>
      </section>
    </div>
  );
}
