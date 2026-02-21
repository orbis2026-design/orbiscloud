"use client";

import React from "react";

type Style = {
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
};

const MC_COLORS: Record<string, string> = {
  "0": "#000000",
  "1": "#0000AA",
  "2": "#00AA00",
  "3": "#00AAAA",
  "4": "#AA0000",
  "5": "#AA00AA",
  "6": "#FFAA00",
  "7": "#AAAAAA",
  "8": "#555555",
  "9": "#5555FF",
  a: "#55FF55",
  b: "#55FFFF",
  c: "#FF5555",
  d: "#FF55FF",
  e: "#FFFF55",
  f: "#FFFFFF",
} as const;

function applyCode(code: string, cur: Style): Style {
  const c = code.toLowerCase();
  if (c in MC_COLORS) return { color: MC_COLORS[c], bold: false, italic: false, underline: false, strike: false };
  if (c === "l") return { ...cur, bold: true };
  if (c === "o") return { ...cur, italic: true };
  if (c === "n") return { ...cur, underline: true };
  if (c === "m") return { ...cur, strike: true };
  if (c === "r") return { color: undefined, bold: false, italic: false, underline: false, strike: false };
  return cur;
}

function splitMc(line: string): { text: string; style: Style }[] {
  // Supports § format codes.
  const out: { text: string; style: Style }[] = [];
  let style: Style = {};
  let buf = "";

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "§" && i + 1 < line.length) {
      // flush buffer
      if (buf) {
        out.push({ text: buf, style });
        buf = "";
      }
      style = applyCode(line[i + 1], style);
      i++; // skip code
      continue;
    }
    buf += ch;
  }
  if (buf) out.push({ text: buf, style });
  return out.length ? out : [{ text: line, style: {} }];
}

function styleToClass(s: Style): string {
  const parts: string[] = ["whitespace-pre-wrap", "break-words"];
  if (s.bold) parts.push("font-semibold");
  if (s.italic) parts.push("italic");
  if (s.underline) parts.push("underline");
  if (s.strike) parts.push("line-through");
  return parts.join(" ");
}

export function McLore({ lines }: { lines: string[] }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/20 p-3 font-mono text-[12px] leading-5">
      {lines.map((line, idx) => {
        const segs = splitMc(line);
        return (
          <div key={idx} className="min-h-[1.1rem] text-white/80">
            {segs.map((s, j) => (
              <span key={j} className={styleToClass(s.style)} style={s.style.color ? { color: s.style.color } : undefined}>
                {s.text}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}
