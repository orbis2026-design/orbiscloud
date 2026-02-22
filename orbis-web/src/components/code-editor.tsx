"use client";

import React, { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/ui";

export function CodeEditor({
  value,
  onChange,
  className,
  label,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  label?: string;
  placeholder?: string;
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const lines = useMemo(() => Math.max(1, value.split("\n").length), [value]);

  return (
    <div className={cn("rounded-2xl border border-white/10 bg-black/20", className)}>
      {label ? <div className="border-b border-white/10 px-4 py-2 text-xs font-semibold text-white/70">{label}</div> : null}
      <div className="relative flex">
        <div
          className="select-none border-r border-white/10 bg-black/30 px-3 py-3 text-right font-mono text-xs text-white/35"
          style={{ width: 52, paddingTop: 12, transform: `translateY(-${scrollTop}px)` }}
          aria-hidden
        >
          {Array.from({ length: lines }).map((_, i) => (
            <div key={i} className="leading-5">
              {i + 1}
            </div>
          ))}
        </div>

        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={(e) => setScrollTop((e.target as HTMLTextAreaElement).scrollTop)}
          placeholder={placeholder}
          className="h-[460px] w-full resize-none bg-transparent p-3 font-mono text-xs leading-5 text-white/80 outline-none"
          spellCheck={false}
        />
      </div>
    </div>
  );
}
