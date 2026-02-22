export function MediaPlaceholders() {
  const items = ["Image", "Icon", "Media", "Banner", "Logo", "Product"];

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <div
          key={item}
          className="rounded-lg border border-dashed border-white/20 bg-white/[0.02] px-2 py-1 text-[11px] uppercase tracking-wide text-white/55"
        >
          {item} placeholder
        </div>
      ))}
    </div>
  );
}
