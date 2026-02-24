import React from "react";
import { auth } from "@/auth";
import { GradientText } from "@/components/gradient-text";
import { CartBadge } from "@/components/cart-badge";
import { AuthButtons } from "@/components/auth-buttons";
import { SmartLink } from "@/components/smart-link";
import { getThemeSettings } from "@/lib/settings";
import { ServerIpBadge } from "@/components/server-ip-badge";
import { AccountLinkedChip } from "@/components/account-linked-chip";
import { ThemeToggle } from "@/components/theme-toggle";
import { CurrencySwitcher } from "@/components/currency-switcher";
import { getStoreSettings } from "@/lib/settings";
import { resolveSessionPrivileges } from "@/lib/session";

const tabs = [
  { href: "/store/category/ranks", label: "Ranks" },
  { href: "/store/category/crates", label: "Crates" },
  { href: "/store/category/passes", label: "Battle Pass" },
  { href: "/store/category/orbs", label: "Orbs" },
];

export async function SiteHeader() {
  const session = await auth();
  const { hasAdminAccess, isOwner } = resolveSessionPrivileges(session);
  const theme = await getThemeSettings();
  const store = await getStoreSettings();
  const serverIp = process.env.NEXT_PUBLIC_SERVER_IP?.trim() || "mc.playorbis.org";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/70 backdrop-blur">
      <div className="container flex h-14 items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <SmartLink href="/" className="flex h-9 min-w-64 items-center overflow-visible font-semibold tracking-tight">
            <GradientText text={theme.brandName} className="w-full truncate text-lg leading-none" />
          </SmartLink>
          <ServerIpBadge ip={serverIp} />
        </div>

        <nav className="hidden md:flex items-center gap-1">
          {tabs.map((t) => (
            <SmartLink
              key={t.href}
              href={t.href}
              className="rounded-xl px-3 py-2 text-sm text-white/70 hover:bg-white/5 hover:text-white"
            >
              {t.label}
            </SmartLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <CurrencySwitcher options={store.currencyOptions ?? [{ code: "USD", symbol: "$", label: "USD" }]} fallbackCode={store.currencyCode ?? "USD"} />
          <ThemeToggle />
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
          <AuthButtons />
        </div>
      </div>
    </header>
  );
}
