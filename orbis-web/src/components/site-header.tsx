import React from "react";
import { auth } from "@/auth";
import { CartBadge } from "@/components/cart-badge";
import { SmartLink } from "@/components/smart-link";
import { getThemeSettings } from "@/lib/settings";
import { ServerIpBadge } from "@/components/server-ip-badge";
import { AccountLinkedChip } from "@/components/account-linked-chip";
import { Header } from "@/components/Header";
import { getStoreSettings } from "@/lib/settings";
import { resolveSessionPrivileges } from "@/lib/session";

const tabs = [
  { href: "/store/category/ranks", label: "Ranks", gradient: "from-amber-300 via-yellow-400 to-orange-500" },
  { href: "/store/category/cosmetics", label: "Cosmetics", gradient: "from-cyan-300 via-sky-400 to-blue-500" },
  { href: "/store/category/passes", label: "Battle Pass", gradient: "from-violet-300 via-purple-400 to-fuchsia-500" },
  { href: "/store/category/orbs", label: "Orbs", gradient: "from-emerald-300 via-teal-400 to-cyan-500" },
];

export async function SiteHeader() {
  const session = await auth();
  const { hasAdminAccess, isOwner } = resolveSessionPrivileges(session);
  const theme = await getThemeSettings();
  const store = await getStoreSettings();
  const serverIp = process.env.NEXT_PUBLIC_SERVER_IP?.trim() || "mc.playorbis.org";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-black/50 backdrop-blur-md">
      <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <SmartLink href="/" className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/20 bg-white/5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
            {store.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.logoUrl} alt="Store logo" className="h-full w-full object-cover" />
            ) : (
              "Logo"
            )}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm text-white/65">{theme.brandName}</div>
            <div className="truncate text-lg font-semibold tracking-tight text-white">Store</div>
          </div>
        </SmartLink>

        <nav className="hidden items-center gap-6 md:flex">
          {tabs.map((tab) => (
            <SmartLink key={tab.href} href={tab.href} className="text-sm font-semibold tracking-wide transition hover:brightness-110">
              <span className={`bg-gradient-to-r ${tab.gradient} bg-clip-text text-transparent`}>{tab.label}</span>
            </SmartLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <div className="mr-2">
            <ServerIpBadge ip={serverIp} label="Server IP" />
          </div>
          <Header
            options={store.currencyOptions ?? [{ code: "USD", symbol: "$", label: "USD" }]}
            fallbackCode={store.currencyCode ?? "USD"}
          />
          <AccountLinkedChip />
          {session?.user && hasAdminAccess ? (
            <SmartLink
              href="/admin"
              title="Admin access affordance"
              aria-label="Admin access"
              className="inline-flex h-1 w-1 overflow-hidden rounded-full border-0 p-0 text-transparent opacity-20 hover:opacity-100 focus:opacity-100"
            >
              •
            </SmartLink>
          ) : null}
          {session?.user && isOwner ? (
            <SmartLink
              href="/owner"
              title="Owner access affordance"
              aria-label="Owner access"
              className="inline-flex h-1 w-1 overflow-hidden rounded-full border-0 p-0 text-transparent opacity-20 hover:opacity-100 focus:opacity-100"
            >
              •
            </SmartLink>
          ) : null}
          <CartBadge />
        </div>
      </div>

      <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 px-4 pb-3 pt-2 md:hidden sm:px-6">
        {tabs.map((tab) => (
          <SmartLink key={tab.href} href={tab.href} className="text-sm font-semibold">
            <span className={`bg-gradient-to-r ${tab.gradient} bg-clip-text text-transparent`}>{tab.label}</span>
          </SmartLink>
        ))}
      </nav>
    </header>
  );
}
