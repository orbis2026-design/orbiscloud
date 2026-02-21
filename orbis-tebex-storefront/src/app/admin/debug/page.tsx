import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";
import { getSiteConfig } from "@/lib/site-config";

export const runtime = "nodejs";

function flag(ok: boolean) {
  return ok ? "✅" : "❌";
}

export default async function AdminDebugPage() {
  const session = await getServerSession(authOptions);
  const discordId = (session as any)?.discordId as string | undefined;
  if (!session || !isAdminDiscordId(discordId)) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-2xl font-semibold">Debug</h1>
        <p className="mt-2 text-white/70">Forbidden.</p>
      </main>
    );
  }

  const cfg = await getSiteConfig();

  const env = {
    TEBEX_WEBSTORE_TOKEN: Boolean(process.env.TEBEX_WEBSTORE_TOKEN),
    NEXTAUTH_URL: Boolean(process.env.NEXTAUTH_URL),
    NEXTAUTH_SECRET: Boolean(process.env.NEXTAUTH_SECRET),
    DISCORD_CLIENT_ID: Boolean(process.env.DISCORD_CLIENT_ID),
    DISCORD_CLIENT_SECRET: Boolean(process.env.DISCORD_CLIENT_SECRET),
    ADMIN_DISCORD_IDS: Boolean(process.env.ADMIN_DISCORD_IDS),
  };

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Debug</h1>
        <Link className="text-sm text-white/70 hover:text-white" href="/admin">
          Back
        </Link>
      </div>

      <div className="mt-6 space-y-3">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="text-sm text-white/60">Environment</div>
          <div className="mt-2 grid grid-cols-1 gap-2 text-sm">
            {Object.entries(env).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between rounded-lg bg-black/20 p-2">
                <div className="font-mono text-white/80">{k}</div>
                <div>{flag(v)}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-white/50">
            Tip: missing Tebex token means listings and basket operations will fail.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="text-sm text-white/60">Config snapshot</div>
          <div className="mt-2 text-sm text-white/70">
            <div>
              Brand: <span className="font-semibold text-white">{cfg.brand?.name}</span>
            </div>
            <div>
              Tabs: <span className="font-semibold text-white">{cfg.header?.tabs?.length ?? 0}</span>
            </div>
            <div>
              Background: <span className="font-semibold text-white">{cfg.theme?.backgroundImageUrl ? "set" : "none"}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
