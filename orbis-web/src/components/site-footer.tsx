import { getThemeSettings } from "@/lib/settings";
import { SmartLink } from "@/components/smart-link";

const paymentMethods = ["Visa", "Mastercard", "PayPal", "Apple Pay", "Google Pay"];

export async function SiteFooter() {
  const theme = await getThemeSettings();

  return (
    <footer className="pb-6 pt-10">
      <div className="mx-auto w-full max-w-6xl">
        <div className="rounded-t-xl border border-white/10 bg-slate-900/95 px-4 py-8 sm:px-6">
          <div className="grid gap-8 md:grid-cols-3">
            <section>
              <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Legal Notices</h3>
              <div className="mt-3 space-y-2 text-sm text-white/60">
                <SmartLink href="/terms" className="block hover:text-white">
                  Terms & Conditions
                </SmartLink>
                <SmartLink href="/privacy" className="block hover:text-white">
                  Privacy Policy
                </SmartLink>
                <SmartLink href="/refunds" className="block hover:text-white">
                  Refund Policy
                </SmartLink>
              </div>
            </section>

            <section>
              <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Helpful Links</h3>
              <div className="mt-3 space-y-2 text-sm text-white/60">
                <SmartLink href="/support" className="block hover:text-white">
                  Support
                </SmartLink>
                <SmartLink href="/store" className="block hover:text-white">
                  Store Home
                </SmartLink>
                <SmartLink href="/store/category/ranks" className="block hover:text-white">
                  Featured Ranks
                </SmartLink>
              </div>
            </section>

            <section>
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
            </section>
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
            <div className="text-xs text-white/50">
              This store is powered by Tebex. Billing, chargebacks, and payment processing are handled by Tebex.
            </div>
          </div>
          <div className="mt-3 text-xs text-white/40">© {new Date().getFullYear()} {theme.brandName}. All rights reserved.</div>
        </div>
      </div>
    </footer>
  );
}
