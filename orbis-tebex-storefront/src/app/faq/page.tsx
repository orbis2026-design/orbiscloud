import { getSiteConfig } from "@/lib/site-config";
import { DeliveryPanel } from "@/components/delivery-panel";
import { ReceiverBanner } from "@/components/receiver-banner";
import { GradientText } from "@/components/gradient-text";
import { RouteLoaderLink } from "@/components/route-loading";

export default async function FaqPage() {
  const cfg = await getSiteConfig();
  const orbsNote = (cfg as any)?.orbs?.note as string | undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-3xl border border-white/10 bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold">
          <GradientText>{cfg.brand.name}</GradientText> <span className="text-white/70">FAQ</span>
        </h1>
        <p className="mt-2 text-sm text-white/70">
          Quick answers for the stuff that causes chargebacks, refunds, and support tickets.
        </p>
      </div>

      <ReceiverBanner compact />

      <div className="grid gap-4">
        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="text-sm font-semibold">Who receives my purchase?</div>
          <p className="mt-2 text-sm text-white/70">
            The Minecraft account shown in the Receiver banner. If it&apos;s wrong, hit <span className="font-semibold">Change</span> before buying.
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="text-sm font-semibold">When do items deliver?</div>
          <p className="mt-2 text-sm text-white/70">
            Usually within minutes after payment completes. Some payment methods can take longer. If you don&apos;t see delivery,
            open a support ticket with your IGN and receipt email.
          </p>
          <div className="mt-4">
            <DeliveryPanel cfg={cfg} compact />
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="text-sm font-semibold">Why are prices shown in Orbs?</div>
          <p className="mt-2 text-sm text-white/70">
            Orbs are the network currency used across Orbis. Tebex still processes checkout in your local currency at payment time.
          </p>
          {orbsNote ? <p className="mt-2 text-xs text-white/55">{orbsNote}</p> : null}
        </div>

        <div className="rounded-3xl border border-white/10 bg-card p-6">
          <div className="text-sm font-semibold">I bought the wrong thing. Can I refund?</div>
          <p className="mt-2 text-sm text-white/70">
            Digital entitlements can be restricted for refunds once delivered. Check the Refund Policy for exact terms.
          </p>
          <div className="mt-3 text-sm">
            <RouteLoaderLink className="text-white/70 hover:text-white" href="/refunds">
              Refund Policy →
            </RouteLoaderLink>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-white/10 bg-card p-6">
        <div className="text-sm font-semibold">Need help?</div>
        <p className="mt-2 text-sm text-white/70">{cfg.support.blurb}</p>
        <div className="mt-4">
          <RouteLoaderLink
            href="/support"
            className="inline-flex h-10 items-center rounded-full border border-white/10 bg-white/10 px-4 text-sm font-semibold text-white hover:border-white/15"
          >
            Support →
          </RouteLoaderLink>
        </div>
      </div>
    </div>
  );
}
