import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminDiscordId } from "@/lib/admin";

export const runtime = "nodejs";

export default async function AdminHomePage() {
  const session = await getServerSession(authOptions);
  const discordId = (session as any)?.discordId as string | undefined;

  if (!session) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="mt-2 text-white/70">Sign in with Discord to continue.</p>
      </main>
    );
  }

  if (!isAdminDiscordId(discordId)) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="mt-2 text-white/70">You do not have access.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <p className="mt-2 text-white/70">Quick tools for merchandising, debugging, and funnel stats.</p>

      <div className="mt-6 grid gap-3">
        <Link className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 hover:bg-white/10" href="/admin/editor">
          <div className="font-medium">Editor</div>
          <div className="text-sm text-white/60">Edit site-config.json, upload assets, validate schema.</div>
        </Link>


        <Link className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 hover:bg-white/10" href="/admin/catalog">
          <div className="font-medium">Catalog</div>
          <div className="text-sm text-white/60">Validate config→Tebex mappings, detect missing/duplicate packages.</div>
        </Link>

        <Link className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 hover:bg-white/10" href="/admin/stats">
          <div className="font-medium">Stats</div>
          <div className="text-sm text-white/60">Page views, add-to-cart, begin-checkout signals.</div>
        </Link>

        <Link className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 hover:bg-white/10" href="/admin/debug">
          <div className="font-medium">Debug</div>
          <div className="text-sm text-white/60">Env checks, Tebex probe, config health.</div>
        </Link>
      </div>
    </main>
  );
}
