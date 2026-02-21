"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { RouteLoaderLink } from "@/components/route-loading";

export function AccountBadge() {
  const { data, status } = useSession();
  const signedIn = status === "authenticated";
  const discordName = (data as any)?.discordUsername as string | undefined;

  if (status === "loading") {
    return <div className="h-9 w-28 animate-pulse rounded-xl border border-white/10 bg-white/5" />;
  }

  if (!signedIn) {
    return (
      <Button variant="ghost" onClick={() => signIn("discord")}>
        Connect Discord
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <RouteLoaderLink className="text-sm text-white/70 hover:text-white" href="/link">
        {discordName ? `@${discordName}` : "Linked"}
      </RouteLoaderLink>
      <Button variant="ghost" onClick={() => signOut()}>
        Sign out
      </Button>
    </div>
  );
}
