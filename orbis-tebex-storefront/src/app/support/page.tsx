import { getSiteConfig } from "@/lib/site-config";

export default async function SupportPage() {
  const cfg = await getSiteConfig();
  const header = (cfg as any)?.header ?? {};
  const support = (cfg as any)?.support ?? {};

  const ticketUrl =
    (typeof support.ticketUrl === "string" && support.ticketUrl) ||
    (typeof header.discordUrl === "string" && header.discordUrl) ||
    "";
  const ticketLabel = typeof support.ticketLabel === "string" ? support.ticketLabel : "Open a support ticket";
  const blurb =
    typeof support.blurb === "string"
      ? support.blurb
      : "Fastest path: open a ticket in Discord. Include your in-game name + purchase email.";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Support</h1>
      <p className="max-w-2xl text-sm text-white/70">{blurb}</p>

      <div className="rounded-3xl border border-white/10 bg-card p-6">
        {ticketUrl ? (
          <a
            href={ticketUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center rounded-full border border-white/10 bg-white/10 px-5 text-sm font-semibold text-white/90 hover:bg-white/15"
          >
            {ticketLabel}
          </a>
        ) : (
          <div className="text-xs text-white/45">Set support.ticketUrl or header.discordUrl in /admin/editor.</div>
        )}
      </div>

      <div className="rounded-3xl border border-white/10 bg-card p-6 text-sm text-white/70">
        Payments are processed by Tebex. For receipt issues or charge disputes, contact Tebex support with your transaction ID.
      </div>
    </div>
  );
}
