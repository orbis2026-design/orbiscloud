import Link from "next/link";
import { CartLink } from "@/components/cart-link";
import { AccountBadge } from "@/components/account-badge";
import { GradientText } from "./gradient-text";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-base font-semibold tracking-tight">
          <GradientText>Orbis</GradientText>
          <span className="text-white/70"> Store</span>
        </Link>

        <nav className="flex items-center gap-5 text-sm text-white/70">
          <Link className="hover:text-white" href="/ranks">Ranks</Link>
          <Link className="hover:text-white" href="/link">Link</Link>
          <CartLink />
          <AccountBadge />
        </nav>
      </div>
    </header>
  );
}
