import { renderMiniMessageToHtml, splitMinecraftFormatting } from "@/lib/mcformat";

export function Lore({ lines }: { lines: string[] }) {
  return (
    <div className="space-y-1 font-mono text-xs leading-relaxed">
      {lines.map((line, idx) => {
        if (line.includes("<gradient:")) {
          return (
            <div
              key={idx}
              className="break-words"
              dangerouslySetInnerHTML={{ __html: renderMiniMessageToHtml(line) }}
            />
          );
        }

        return (
          <div key={idx} className="break-words">
            {splitMinecraftFormatting(line).map((p, i) => (
              <span key={i} className={p.cls}>
                {p.text}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}
