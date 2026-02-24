"use client";

import { useEffect, useState } from "react";

const USERNAME_KEY = "orbis.minecraft_username";

export function AccountLinkedChip() {
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    const value = window.localStorage.getItem(USERNAME_KEY)?.trim();
    setUsername(value || null);
  }, []);

  if (!username) return null;

  return (
    <div className="hidden xl:flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2 text-xs text-white/80">
      <div className="h-5 w-5 rounded-md border border-white/10 bg-white/10" />
      <div className="leading-tight">
        <div className="text-white/90">Receiver</div>
        <div className="text-white/60">{username}</div>
      </div>
    </div>
  );
}
