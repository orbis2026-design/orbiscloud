import { CartLink } from "@/components/cart-link";
import { AccountBadge } from "@/components/account-badge";
import { GradientText } from "@/components/gradient-text";
import { RouteLoaderLink } from "@/components/route-loading";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <RouteLoaderLink href="/" className="text-base font-semibold tracking-tight">
          <GradientText>Orbis</GradientText>
          <span className="text-white/70"> Store</span>
        </RouteLoaderLink>

        <nav className="flex items-center gap-5 text-sm text-white/70">
          <RouteLoaderLink className="hover:text-white" href="/ranks">
            Ranks
          </RouteLoaderLink>
          <RouteLoaderLink className="hover:text-white" href="/link">
            Link
          </RouteLoaderLink>
          <CartLink />
          <AccountBadge />
        </nav>
      </div>
    </header>
  );
}
