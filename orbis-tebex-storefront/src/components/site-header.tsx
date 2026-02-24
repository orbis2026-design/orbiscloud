import { CartLink } from "@/components/cart-link";
import { AccountBadge } from "@/components/account-badge";
import { RouteLoaderLink } from "@/components/route-loading";
import { getSiteConfig } from "@/lib/site-config";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";

const categoryLinks = [
  { label: "Ranks", href: "/ranks", gradient: "from-amber-300 via-yellow-400 to-orange-500" },
  { label: "Cosmetics", href: "/shop", gradient: "from-cyan-300 via-sky-400 to-blue-500" },
  { label: "Battle Pass", href: "/battle-pass", gradient: "from-violet-300 via-purple-400 to-fuchsia-500" },
  { label: "Orbs", href: "/orbs", gradient: "from-emerald-300 via-teal-400 to-cyan-500" },
];

export async function SiteHeader() {
  const cfg = await getSiteConfig();
  const header = (cfg as any)?.header ?? {};
  const session = await getServerSession(authOptions);
  const admin = isAdminDiscordId((session as any)?.discordId);

  const serverIp = typeof header?.serverIp === "string" && header.serverIp.length > 0 ? header.serverIp : "play.orbis.net";

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-black/50 backdrop-blur-md">
      <div className="px-4 py-4 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <RouteLoaderLink href="/" className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
              Logo
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm text-white/65">{cfg.brand.name}</div>
              <div className="truncate text-lg font-semibold tracking-tight text-white">Store</div>
            </div>
          </RouteLoaderLink>

          <nav className="hidden items-center gap-6 md:flex">
            {categoryLinks.map((link) => (
              <RouteLoaderLink key={link.href} href={link.href} className="text-sm font-semibold tracking-wide transition hover:brightness-110">
                <span className={`bg-gradient-to-r ${link.gradient} bg-clip-text text-transparent`}>{link.label}</span>
              </RouteLoaderLink>
            ))}
          </nav>

          <div className="flex items-center justify-end gap-3">
            <div className="mr-3 hidden rounded-md border border-cyan-300/25 bg-slate-900/90 px-3 py-1.5 text-right md:block">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-200/80">Server IP</div>
              <div className="text-sm font-semibold text-cyan-100">{serverIp}</div>
            </div>
            {admin ? (
              <RouteLoaderLink className="hidden text-sm text-white/70 hover:text-white sm:inline" href="/admin">
                Admin
              </RouteLoaderLink>
            ) : null}
            <CartLink />
            <AccountBadge />
          </div>
        </div>

        <nav className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 md:hidden">
          {categoryLinks.map((link) => (
            <RouteLoaderLink key={link.href} href={link.href} className="text-sm font-semibold">
              <span className={`bg-gradient-to-r ${link.gradient} bg-clip-text text-transparent`}>{link.label}</span>
            </RouteLoaderLink>
          ))}
        </nav>
      </div>
    </header>
  );
}
