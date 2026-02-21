import { CartLink } from "@/components/cart-link";
import { AccountBadge } from "@/components/account-badge";
import { GradientText } from "@/components/gradient-text";
import { RouteLoaderLink } from "@/components/route-loading";
import { ServerBar } from "@/components/server-bar";
import { getSiteConfig } from "@/lib/site-config";

export async function SiteHeader() {
  const cfg = await getSiteConfig();
  const header = (cfg as any)?.header ?? {};
  const tabs = Array.isArray(header?.tabs) ? (header.tabs as any[]) : [];

  const showTopbar = header?.enabled !== false && typeof header?.serverIp === "string" && header.serverIp.length > 0;

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-bg/85 backdrop-blur">
      {showTopbar ? (
        <div className="border-b border-white/10 bg-black/15">
          <div className="mx-auto max-w-6xl px-4 py-2">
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
        </div>
      ) : null}

      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <RouteLoaderLink href="/" className="text-base font-semibold tracking-tight">
          <span className="inline-flex items-center gap-3">
            {cfg.brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cfg.brand.logoUrl} alt="" className="h-7 w-7 rounded-lg" />
            ) : null}
            <span>
              <GradientText>{cfg.brand.name}</GradientText>
              <span className="text-white/70"> {cfg.brand.storeSuffix}</span>
            </span>
          </span>
        </RouteLoaderLink>

        <nav className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 text-sm text-white/70">
          {(tabs.length ? tabs : [{ label: "Store", href: "/shop" }]).map((t, i) => (
            <RouteLoaderLink key={`${t?.href ?? i}`} className="hover:text-white" href={String(t.href)}>
              {String(t.label)}
            </RouteLoaderLink>
          ))}
          <RouteLoaderLink className="hover:text-white" href="/link">
            Link
          </RouteLoaderLink>
          <RouteLoaderLink className="hover:text-white" href="/admin">
            Admin
          </RouteLoaderLink>
          <CartLink />
          <AccountBadge />
        </nav>
      </div>
    </header>
  );
}
