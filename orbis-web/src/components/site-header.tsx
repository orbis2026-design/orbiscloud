import { auth } from "@/auth";
import { GradientText } from "@/components/gradient-text";
import { CartBadge } from "@/components/cart-badge";
import { AuthButtons } from "@/components/auth-buttons";
import { SmartLink } from "@/components/smart-link";
import { getThemeSettings } from "@/lib/settings";
import { Badge } from "@/components/ui/badge";

const tabs = [
  { href: "/store?c=ranks", label: "Ranks" },
  { href: "/store?c=crates", label: "Crates" },
  { href: "/battle-pass", label: "Battle Pass" },
  { href: "/store?c=orbs", label: "Orbs" },
  { href: "/search", label: "Search" },
];

export async function SiteHeader() {
  const session = await auth();
  const role = session?.user?.role ?? "USER";
  const theme = await getThemeSettings();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/70 backdrop-blur">
      <div className="container flex h-14 items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <SmartLink href="/" className="font-semibold tracking-tight">
            <GradientText text={theme.brandName} className="text-lg" />
          </SmartLink>
          <Badge className="hidden sm:inline-flex">Store</Badge>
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
          {session?.user && (role === "EDITOR" || role === "ADMIN") ? (
            <SmartLink
              href="/studio"
              className="hidden sm:inline-flex rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
            >
              Studio
            </SmartLink>
          ) : null}
          <CartBadge />
          <AuthButtons />
        </div>
      </div>
    </header>
  );
}
