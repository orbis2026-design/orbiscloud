import { getSiteConfig } from "@/lib/site-config";
import { RouteLoaderLink } from "@/components/route-loading";

const paymentMethods = ["VISA", "Mastercard", "PayPal", "Apple Pay", "Google Pay"];

export async function SiteFooter() {
  const cfg = await getSiteConfig();
  const footer = (cfg as any)?.footer ?? {};

  return (
    <footer className="pb-6 pt-10">
      <div className="mx-auto w-full max-w-6xl">
        <div className="rounded-t-xl border border-white/10 bg-slate-900/95 px-4 py-8 sm:px-6">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Legal Notices</h3>
              <div className="mt-3 space-y-2 text-sm text-white/60">
                <RouteLoaderLink href="/terms" className="block hover:text-white">
                  Terms & Conditions
                </RouteLoaderLink>
                <RouteLoaderLink href="/refunds" className="block hover:text-white">
                  Refund Policy
                </RouteLoaderLink>
                <p>{String(footer?.disclaimer ?? "Not affiliated with Mojang, AB.")}</p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Helpful Links</h3>
              <div className="mt-3 space-y-2 text-sm text-white/60">
                <RouteLoaderLink href="/support" className="block hover:text-white">
                  Support
                </RouteLoaderLink>
                <RouteLoaderLink href="/shop" className="block hover:text-white">
                  Shop
                </RouteLoaderLink>
                <RouteLoaderLink href="/link" className="block hover:text-white">
                  Link Account
                </RouteLoaderLink>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Payment Methods</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {paymentMethods.map((method) => (
                  <span
                    key={method}
                    className="rounded-md border border-white/15 bg-black/25 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white/75"
                  >
                    {method}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-b-xl border border-t-0 border-white/10 bg-black/35 px-4 py-5 backdrop-blur-sm sm:px-6">
          <div className="flex flex-col gap-3 text-sm text-white/65 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <a href="https://discord.com" target="_blank" rel="noreferrer" className="hover:text-white">
                Discord
              </a>
              <a href="https://x.com" target="_blank" rel="noreferrer" className="hover:text-white">
                X / Twitter
              </a>
              <a href="https://youtube.com" target="_blank" rel="noreferrer" className="hover:text-white">
                YouTube
              </a>
            </div>
            <div className="text-xs text-white/50">This store is powered by Tebex and follows Tebex terms for billing and chargebacks.</div>
          </div>
          <div className="mt-3 text-xs text-white/40">© {new Date().getFullYear()} {cfg.brand.name}. All rights reserved.</div>
        </div>
      </div>
    </footer>
  );
}
