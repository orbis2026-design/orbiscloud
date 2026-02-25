"use client";

import { CurrencySwitcher } from "@/components/currency-switcher";
import { useEffect, useMemo, useState } from "react";

type CurrencyOption = { code: string; symbol: string; label: string };

type HeaderProps = {
  options: CurrencyOption[];
  fallbackCode: string;
};

const USERNAME_KEY = "orbis.minecraft_username";
const USERNAME_REGEX = /^[A-Za-z0-9_]{1,16}$/;

export function Header({ options, fallbackCode }: HeaderProps) {
  const [username, setUsername] = useState("");
  const [draftUsername, setDraftUsername] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(USERNAME_KEY)?.trim() ?? "";
    if (!stored) return;
    setUsername(stored);
    setDraftUsername(stored);
  }, []);

  useEffect(() => {
    const value = username.trim();
    if (!value) {
      window.localStorage.removeItem(USERNAME_KEY);
      document.cookie = "orbis_receiver=; path=/; max-age=0; samesite=lax";
      return;
    }

    window.localStorage.setItem(USERNAME_KEY, value);
    document.cookie = `orbis_receiver=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
  }, [username]);

  const avatarName = useMemo(() => (username ? username : "steve"), [username]);

  function submitUsername() {
    const next = draftUsername.trim();
    if (!USERNAME_REGEX.test(next)) return;
    setUsername(next);
    setEditing(false);
  }

  function logout() {
    setUsername("");
    setDraftUsername("");
    setEditing(false);
  }

  return (
    <div className="flex items-center rounded-2xl border border-white/15 bg-black/30 shadow-[0_0_0_1px_rgba(255,255,255,0.03)] backdrop-blur">
      <div className="relative border-r border-white/10 p-1.5">
        <div className="group relative">
          {username ? (
            <button
              type="button"
              onClick={logout}
              className="relative flex h-9 min-w-[180px] items-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] px-2 text-left transition hover:border-red-400/30"
              aria-label="Logout receiver"
              title="Logout"
            >
              <span className="pointer-events-none flex w-full items-center gap-2 transition duration-200 group-hover:opacity-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://mc-heads.net/avatar/${encodeURIComponent(avatarName)}/100`}
                  alt={`${username} avatar`}
                  className="h-6 w-6 rounded-[4px]"
                />
                <span className="max-w-[120px] truncate text-sm font-medium text-white/90">
                  {username}
                </span>
              </span>
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold text-red-400 opacity-0 transition duration-200 group-hover:opacity-100">
                Logout
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEditing((open) => !open)}
              className="flex h-9 min-w-[180px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2 text-left transition hover:border-white/20"
              aria-expanded={editing}
              aria-label="Set Minecraft username"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="https://mc-heads.net/avatar/steve/100"
                alt="Steve avatar"
                className="h-6 w-6 rounded-[4px]"
              />
              <span className="text-sm font-medium text-white/85">Login</span>
            </button>
          )}
        </div>

        {editing && !username ? (
          <div className="absolute right-0 top-[calc(100%+0.4rem)] z-20 w-64 rounded-xl border border-white/15 bg-[#0b0b0f] p-2 shadow-2xl">
            <label
              htmlFor="receiver-ign"
              className="mb-1 block px-1 text-[11px] font-semibold uppercase tracking-wide text-white/55"
            >
              Receiver Username
            </label>
            <div className="flex items-center gap-2">
              <input
                id="receiver-ign"
                value={draftUsername}
                onChange={(e) => setDraftUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitUsername();
                }}
                placeholder="Minecraft username"
                className="h-9 w-full rounded-lg border border-white/15 bg-white/5 px-2 text-sm text-white outline-none ring-0 placeholder:text-white/35 focus:border-cyan-400/70"
              />
              <button
                type="button"
                onClick={submitUsername}
                className="h-9 rounded-lg bg-cyan-500 px-3 text-sm font-semibold text-black transition hover:bg-cyan-400"
              >
                Set
              </button>
            </div>
            <p className="mt-1 px-1 text-[11px] text-white/45">
              Letters, numbers, and underscores only (max 16).
            </p>
          </div>
        ) : null}
      </div>

      <div className="p-1.5">
        <CurrencySwitcher
          options={options}
          fallbackCode={fallbackCode}
          className="h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3"
        />
      </div>
    </div>
  );
}
