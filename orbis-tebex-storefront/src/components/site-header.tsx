import { CartLink } from "@/components/cart-link";
import { AccountBadge } from "@/components/account-badge";
import { GradientText } from "@/components/gradient-text";
import { RouteLoaderLink } from "@/components/route-loading";
import { ServerBar } from "@/components/server-bar";
import { getSiteConfig } from "@/lib/site-config";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";

export async function SiteHeader() {
  const cfg = await getSiteConfig();
  const header = (cfg as any)?.header ?? {};
  const tabs = Array.isArray(header?.tabs) ? (header.tabs as any[]) : [];

  const showTopbar = header?.enabled !== false && typeof header?.serverIp === "string" && header.serverIp.length > 0;

  const session = await getServerSession(authOptions);
  const admin = isAdminDiscordId((session as any)?.discordId);

  const navTabs = (tabs.length ? tabs : [{ label: "Store", href: "/shop" }]).map((t, i) => ({
    label: String(t?.label ?? `Tab ${i + 1}`),
    href: String(t?.href ?? "/shop"),
  }));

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

      <div className="mx-auto max-w-6xl px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          {/* Left */}
          <div className="flex min-w-0 items-center gap-3">
            <RouteLoaderLink href="/" className="text-base font-semibold tracking-tight">
              <span className="inline-flex items-center gap-3">
                {cfg.brand.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cfg.brand.logoUrl} alt="" className="h-8 w-8 rounded-xl" />
                ) : null}
                <span className="truncate">
                  <GradientText>{cfg.brand.name}</GradientText>
                  <span className="text-white/70"> {cfg.brand.storeSuffix}</span>
                </span>
              </span>
            </RouteLoaderLink>
          </div>

          {/* Center */}
          <nav className="hidden flex-1 items-center justify-center gap-6 text-sm text-white/70 md:flex">
            {navTabs.map((t) => (
              <RouteLoaderLink key={t.href} className="hover:text-white" href={t.href}>
                {t.label}
              </RouteLoaderLink>
            ))}
          </nav>

          {/* Right */}
          <div className="flex items-center justify-end gap-3 text-sm text-white/70">
            <RouteLoaderLink className="hidden hover:text-white sm:inline" href="/faq">
              FAQ
            </RouteLoaderLink>
            {admin ? (
              <RouteLoaderLink className="hidden hover:text-white sm:inline" href="/admin">
                Admin
              </RouteLoaderLink>
            ) : null}
            <CartLink />
            <AccountBadge />
          </div>
        </div>

        {/* Mobile tabs */}
        <nav className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/70 md:hidden">
          {navTabs.map((t) => (
            <RouteLoaderLink key={t.href} className="hover:text-white" href={t.href}>
              {t.label}
            </RouteLoaderLink>
          ))}
          <RouteLoaderLink className="hover:text-white" href="/faq">
            FAQ
          </RouteLoaderLink>
          {admin ? (
            <RouteLoaderLink className="hover:text-white" href="/admin">
              Admin
            </RouteLoaderLink>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
