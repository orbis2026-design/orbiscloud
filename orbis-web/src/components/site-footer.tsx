import { getThemeSettings, getStoreSettings } from "@/lib/settings";
import { GradientText } from "@/components/gradient-text";

export async function SiteFooter() {
  const theme = await getThemeSettings();
  const store = await getStoreSettings();

  return (
    <footer className="mt-16 border-t border-white/10 bg-slate-950/70">
      <div className="container py-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-white/70">
            <GradientText text={theme.brandName} className="font-semibold text-white" /> •{" "}
            <span className="text-white/55">Currency: {store.currencyName}</span>
          </div>
          <div className="flex gap-4 text-sm text-white/60">
            <a href="/docs">Docs</a>
            <a href="/support">Support</a>
            <a href="/legal">Terms</a>
            <a href="/privacy">Privacy</a>
          </div>
        </div>

        <p className="mt-6 text-xs text-white/45">
          Payments and fulfillment are handled by Tebex (in Milestone 4). Delivery can take a few minutes depending on
          queue load.
        </p>
      </div>
    </footer>
  );
}
