import { createElement, type ReactNode } from "react";

const COLOR_MAP: Record<string, string> = {
  "0": "text-black",
  "1": "text-blue-600",
  "2": "text-emerald-500",
  "3": "text-cyan-400",
  "4": "text-red-500",
  "5": "text-fuchsia-500",
  "6": "text-amber-400",
  "7": "text-white/70",
  "8": "text-white/50",
  "9": "text-blue-300",
  a: "text-emerald-300",
  b: "text-sky-300",
  c: "text-rose-300",
  d: "text-fuchsia-300",
  e: "text-yellow-300",
  f: "text-white",
};

const NAMED_COLOR_MAP: Record<string, string> = {
  black: "#000000",
  dark_blue: "#0000AA",
  dark_green: "#00AA00",
  dark_aqua: "#00AAAA",
  dark_red: "#AA0000",
  dark_purple: "#AA00AA",
  gold: "#FFAA00",
  gray: "#AAAAAA",
  dark_gray: "#555555",
  blue: "#5555FF",
  green: "#55FF55",
  aqua: "#55FFFF",
  red: "#FF5555",
  light_purple: "#FF55FF",
  yellow: "#FFFF55",
  white: "#FFFFFF",
};

function normalizeGradientColor(raw: string): string | null {
  const color = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  return NAMED_COLOR_MAP[color] ?? null;
}

export function renderMiniMessage(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const gradientRegex = /<gradient:([^:>]+):([^>]+)>([\s\S]*?)<\/gradient>/gi;

  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = gradientRegex.exec(line)) !== null) {
    const [fullMatch, rawFrom, rawTo, rawText] = match;
    const start = match.index;

    if (start > cursor) {
      nodes.push(line.slice(cursor, start));
    }

    const from = normalizeGradientColor(String(rawFrom));
    const to = normalizeGradientColor(String(rawTo));
    const text = String(rawText ?? "");

    if (!from || !to) {
      nodes.push(text);
    } else {
      nodes.push(
        createElement(
          "span",
          {
            key: `${start}-${from}-${to}`,
            style: {
              backgroundImage: `linear-gradient(to right, ${from}, ${to})`,
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            },
          },
          text,
        ),
      );
    }

    cursor = start + fullMatch.length;
  }

  if (cursor < line.length) {
    nodes.push(line.slice(cursor));
  }

  return nodes.length ? nodes : [line];
}

export function splitMinecraftFormatting(line: string): { cls: string; text: string }[] {
  const parts: { cls: string; text: string }[] = [];
  let cls = "text-white/80";
  let buf = "";

  const flush = () => {
    if (buf.length > 0) parts.push({ cls, text: buf });
    buf = "";
  };

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if ((ch === "§" || ch === "&") && i + 1 < line.length) {
      const code = line[i + 1]!.toLowerCase();
      flush();
      if (code === "r") cls = "text-white/80";
      else if (COLOR_MAP[code]) cls = COLOR_MAP[code]!;
      i++;
      continue;
    }
    buf += ch;
  }
  flush();
  return parts;
}
