"use client";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const USERNAME_KEY = "orbis.minecraft_username";

export function StoreIdentityCard() {
  const [username, setUsername] = useState("");

  useEffect(() => {
    const stored = window.localStorage.getItem(USERNAME_KEY)?.trim();
    if (stored) setUsername(stored);
  }, []);

  useEffect(() => {
    const value = username.trim();
    if (!value) return;
    window.localStorage.setItem(USERNAME_KEY, value);
    document.cookie = `orbis_receiver=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
  }, [username]);

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="text-base font-semibold">Receiver Identity</div>
        <div className="text-sm text-white/60">Use your Minecraft username for checkout and delivery targeting.</div>
        <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Minecraft username" />
      </CardContent>
    </Card>
  );
}
