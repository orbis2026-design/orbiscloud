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

export function splitMinecraftFormatting(line: string): { cls: string; text: string }[] {
  // Very small subset: color codes and reset. Keep it predictable.
  const parts: { cls: string; text: string }[] = [];
  let cls = "text-white/80";
  let buf = "";

  const flush = () => {
    if (buf.length > 0) parts.push({ cls, text: buf });
    buf = "";
  };

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "§" && i + 1 < line.length) {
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
