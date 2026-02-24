"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

type CurrencyOption = { code: string; symbol: string; label: string };

type HeaderProps = {
  options: CurrencyOption[];
  fallbackCode: string;
};

const CURRENCY_KEY = "orbis.currency";
const USERNAME_KEY = "orbis.minecraft_username";

export function Header({ options, fallbackCode }: HeaderProps) {
  const [currency, setCurrency] = useState(fallbackCode);
  const [username, setUsername] = useState<string | null>(null);
  const [draftUsername, setDraftUsername] = useState("");
  const [isPromptOpen, setIsPromptOpen] = useState(false);

  useEffect(() => {
    const storedCurrency = window.localStorage.getItem(CURRENCY_KEY);
    if (storedCurrency && options.some((option) => option.code === storedCurrency)) {
      setCurrency(storedCurrency);
    }

    const storedUsername = window.localStorage.getItem(USERNAME_KEY)?.trim();
    if (storedUsername) {
      setUsername(storedUsername);
      setDraftUsername(storedUsername);
    }
  }, [options]);

  const avatarUrl = useMemo(
    () => `https://mc-heads.net/avatar/${encodeURIComponent(username || "steve")}/100`,
    [username],
  );

  function updateCurrency(next: string) {
    setCurrency(next);
    window.localStorage.setItem(CURRENCY_KEY, next);
    document.cookie = `orbis_currency=${encodeURIComponent(next)}; path=/; max-age=31536000; samesite=lax`;
  }

  function saveUsername() {
    const nextUsername = draftUsername.trim();
    if (!nextUsername) {
      return;
    }

    setUsername(nextUsername);
    window.localStorage.setItem(USERNAME_KEY, nextUsername);
    document.cookie = `orbis_receiver=${encodeURIComponent(nextUsername)}; path=/; max-age=31536000; samesite=lax`;
    setIsPromptOpen(false);
  }

  function logout() {
    setUsername(null);
    setDraftUsername("");
    window.localStorage.removeItem(USERNAME_KEY);
    document.cookie = "orbis_receiver=; path=/; max-age=0; samesite=lax";
  }

  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        {!username ? (
          <button
            type="button"
            onClick={() => setIsPromptOpen((value) => !value)}
            className="inline-flex h-9 items-center gap-2 rounded-l-xl rounded-r-md border border-white/10 bg-white/5 px-2.5 text-sm text-white/80 transition hover:bg-white/10"
          >
            <Image src={avatarUrl} alt="Default Minecraft avatar" width={24} height={24} className="h-6 w-6 rounded" unoptimized />
            <span>Username</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={logout}
            className="group inline-flex h-9 items-center gap-2 rounded-l-xl rounded-r-md border border-emerald-300/25 bg-emerald-400/10 px-2.5 text-sm text-emerald-50 transition hover:border-red-300/40 hover:bg-red-500/20"
          >
            <Image src={avatarUrl} alt={`${username} avatar`} width={24} height={24} className="h-6 w-6 rounded" unoptimized />
            <span className="transition group-hover:hidden">{username}</span>
            <span className="hidden transition group-hover:inline">Logout</span>
          </button>
        )}

        {isPromptOpen && !username ? (
          <div className="absolute right-0 top-11 z-50 w-64 rounded-xl border border-white/10 bg-slate-950/95 p-3 shadow-2xl backdrop-blur">
            <label htmlFor="minecraft-username" className="text-xs text-white/65">
              Enter Minecraft username
            </label>
            <input
              id="minecraft-username"
              value={draftUsername}
              onChange={(event) => setDraftUsername(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  saveUsername();
                }
              }}
              placeholder="Notch"
              className="mt-2 h-9 w-full rounded-lg border border-white/10 bg-white/5 px-2 text-sm text-white outline-none ring-0 placeholder:text-white/40 focus:border-white/25"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPromptOpen(false)}
                className="rounded-lg px-2 py-1 text-xs text-white/70 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveUsername}
                className="rounded-lg bg-emerald-400/20 px-2 py-1 text-xs text-emerald-100 hover:bg-emerald-400/30"
              >
                Save
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <select
        value={currency}
        onChange={(event) => updateCurrency(event.target.value)}
        className="h-9 rounded-l-md rounded-r-xl border border-white/10 bg-white/5 px-2 text-sm text-white/85"
        aria-label="Currency"
        title="Currency"
      >
        {options.map((option) => (
          <option key={option.code} value={option.code}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
