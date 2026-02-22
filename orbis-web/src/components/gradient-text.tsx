import type { ReactNode } from "react";
import React from "react";
import { parseGradientMarkup, type Segment } from "@/lib/gradient";
import { cn } from "@/lib/ui";

function renderSeg(seg: Segment, key: number): ReactNode {
  if (seg.type === "text") return <span key={key}>{seg.value}</span>;
  if (seg.type === "bold") return <strong key={key}>{seg.children.map(renderSeg as any)}</strong>;
  if (seg.type === "gradient") {
    return (
      <span
        key={key}
        className="bg-clip-text text-transparent"
        style={{
          backgroundImage: `linear-gradient(90deg, ${seg.from}, ${seg.to})`,
        }}
      >
        {seg.children.map(renderSeg as any)}
      </span>
    );
  }
  return null;
}

export function GradientText({ text, className }: { text: string; className?: string }) {
  const segs = parseGradientMarkup(text);
  return <span className={cn(className)}>{segs.map((s, i) => renderSeg(s, i))}</span>;
}