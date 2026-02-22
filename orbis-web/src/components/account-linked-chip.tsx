"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";

type LinkedAccount = {
  uuid: string;
  ign: string;
};

function headUrl(uuid: string) {
  return `https://mc-heads.net/avatar/${encodeURIComponent(uuid)}/32`;
}

export function AccountLinkedChip() {
  const { data: session, status } = useSession();
  const [active, setActive] = useState<LinkedAccount | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;

    fetch("/api/orbis/linked", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const account = Array.isArray(data?.accounts) ? data.accounts[0] : null;
        if (account?.uuid && account?.ign) {
          setActive({ uuid: account.uuid, ign: account.ign });
        }
      })
      .catch(() => null);
  }, [status]);

  const discord = useMemo(() => session?.discordUsername || session?.user?.name || "Discord", [session?.discordUsername, session?.user?.name]);

  if (status !== "authenticated") return null;

  return (
    <div className="hidden xl:flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white/80">
      {active ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={headUrl(active.uuid)} alt={active.ign} className="h-6 w-6 rounded-md border border-white/10" />
      ) : (
        <div className="h-6 w-6 rounded-md border border-white/10 bg-white/10" />
      )}
      <div className="leading-tight">
        <div className="text-white/90">@{discord}</div>
        <div className="text-white/60">{active?.ign ?? "not linked"}</div>
      </div>
    </div>
  );
}
