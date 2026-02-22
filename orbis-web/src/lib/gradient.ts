type Segment =
  | { type: "text"; value: string }
  | { type: "bold"; children: Segment[] }
  | { type: "gradient"; from: string; to: string; children: Segment[] };

const GRAD_RE = /<gradient:([^:>]+):([^>]+)>([\s\S]*?)<\/gradient>/g;
const BOLD_RE = /<bold>([\s\S]*?)<\/bold>/g;

function parseInline(input: string): Segment[] {
  // Parse nested tags by repeatedly replacing outermost matches.
  const segs: Segment[] = [];
  let i = 0;

  const nextMatch = () => {
    const g = GRAD_RE.exec(input);
    const b = BOLD_RE.exec(input);
    // reset lastIndex logic: we need earliest match among both
    const candidates = [g, b].filter(Boolean) as RegExpExecArray[];
    if (candidates.length === 0) return null;
    candidates.sort((a, c) => a.index - c.index);
    return candidates[0];
  };

  // Reset regex state
  GRAD_RE.lastIndex = 0;
  BOLD_RE.lastIndex = 0;

  while (true) {
    const m = nextMatch();
    if (!m) break;
    const start = m.index;
    const full = m[0];
    const end = start + full.length;

    if (start > i) segs.push({ type: "text", value: input.slice(i, start) });

    if (full.startsWith("<bold>")) {
      const inner = m[1] ?? "";
      segs.push({ type: "bold", children: parseInline(inner) });
    } else if (full.startsWith("<gradient:")) {
      const from = m[1] ?? "#ffffff";
      const to = m[2] ?? "#ffffff";
      const inner = m[3] ?? "";
      segs.push({ type: "gradient", from, to, children: parseInline(inner) });
    } else {
      segs.push({ type: "text", value: full });
    }

    i = end;
    // Reset regex state from current index to avoid skipping due to dual exec
    GRAD_RE.lastIndex = i;
    BOLD_RE.lastIndex = i;
  }

  if (i < input.length) segs.push({ type: "text", value: input.slice(i) });
  return segs;
}

export function parseGradientMarkup(input: string): Segment[] {
  return parseInline(input);
}

export function segmentsToPlainText(segs: Segment[]): string {
  const out: string[] = [];
  for (const s of segs) {
    if (s.type === "text") out.push(s.value);
    if (s.type === "bold") out.push(segmentsToPlainText(s.children));
    if (s.type === "gradient") out.push(segmentsToPlainText(s.children));
  }
  return out.join("");
}

export type { Segment };
