import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { uploadMediaAction } from "@/app/studio/media/actions";
import { SmartLink } from "@/components/smart-link";

const ASSET_TYPES = ["image", "icon", "border", "render", "background", "sticker", "logo", "banner", "product"] as const;

export default async function StudioMedia({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const type = typeof sp.type === "string" ? sp.type : "all";
  const category = typeof sp.category === "string" ? sp.category : "";
  const product = typeof sp.product === "string" ? sp.product : "";
  const tag = typeof sp.tag === "string" ? sp.tag.toLowerCase().trim() : "";

  const media = await (async () => {
    try {
      return await prisma.media.findMany({
        where: {
          ...(type !== "all" ? { assetType: type } : {}),
          ...(category ? { relatedCategory: category.toLowerCase() } : {}),
          ...(product ? { relatedProductKey: product } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 60,
        select: {
          id: true,
          url: true,
          mime: true,
          size: true,
          alt: true,
          createdAt: true,
          assetType: true,
          tags: true,
          relatedCategory: true,
          relatedProductKey: true,
          focalX: true,
          focalY: true,
        },
      });
    } catch {
      // Backward-compatibility fallback for instances with stale schema.
      const legacy = await prisma.media.findMany({
        where: {
          ...(type !== "all" ? { assetType: type } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 60,
        select: {
          id: true,
          url: true,
          mime: true,
          size: true,
          alt: true,
          createdAt: true,
        },
      });
      return legacy.map((m) => ({
        ...m,
        assetType: "image",
        tags: [] as string[],
        relatedCategory: null,
        relatedProductKey: null,
        focalX: 0.5,
        focalY: 0.5,
      }));
    }
  })();

  const filteredByTag = tag
    ? media.filter((m) => (Array.isArray(m.tags) ? m.tags.map((x) => String(x).toLowerCase()).includes(tag) : false))
    : media;

  async function upload(formData: FormData) {
    "use server";
    await uploadMediaAction(formData);
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Media</div>
        <div className="mt-1 text-sm text-white/60">Artwork pipeline assets: icon, border, render, background, sticker, logo, banner, product.</div>
      </div>

      <Card>
        <CardContent>
          <form action={upload} encType="multipart/form-data" className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1 md:col-span-2">
              <div className="text-xs text-white/60">Files</div>
              <input
                name="files[]"
                type="file"
                multiple
                required
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="block w-full cursor-pointer rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-sm file:text-white hover:bg-white/10"
              />
              <div className="text-[11px] text-white/40">Upload one or more files (png/jpg/webp/gif, max 3MB each)</div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Alt text</div>
              <Input name="alt" placeholder="optional" />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Asset type</div>
              <select name="assetType" className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white">
                {ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Tags (comma-separated)</div>
              <Input name="tags" placeholder="sale, best-value, rank" />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Related category</div>
              <Input name="relatedCategory" placeholder="ranks" />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Related product key</div>
              <Input name="relatedProductKey" placeholder="rank_cumulus" />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Focal point X (0-1)</div>
              <Input name="focalX" type="number" step="0.01" min="0" max="1" defaultValue="0.5" />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Focal point Y (0-1)</div>
              <Input name="focalY" type="number" step="0.01" min="0" max="1" defaultValue="0.5" />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" variant="subtle">
                Upload
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3">
          <div className="text-sm font-semibold text-white/85">Filter assets</div>
          <form className="grid gap-2 md:grid-cols-4" method="get">
            <select name="type" defaultValue={type} className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white">
              <option value="all">all types</option>
              {ASSET_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <Input name="category" defaultValue={category} placeholder="category" />
            <Input name="product" defaultValue={product} placeholder="product key" />
            <Input name="tag" defaultValue={tag} placeholder="tag" />
            <Button type="submit" variant="subtle" className="md:col-span-4 w-fit">Apply filters</Button>
          </form>
          {(type !== "all" || category || product || tag) ? (
            <SmartLink href="/studio/media" className="text-xs underline decoration-white/25">Clear filters</SmartLink>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {filteredByTag.map((m) => (
          <Card key={m.id}>
            <CardContent className="space-y-2">
              <img src={m.url} alt={m.alt} className="h-40 w-full rounded-xl object-cover" loading="lazy" />
              <div className="text-xs text-white/55 break-all">{m.url}</div>
              <div className="flex items-center justify-between text-[11px] text-white/40">
                <span>{m.mime}</span>
                <span>{Math.round(m.size / 1024)} KB</span>
              </div>
              <div className="text-[11px] text-white/50">Type: <span className="font-mono">{m.assetType}</span></div>
              <div className="text-[11px] text-white/50">Tags: {Array.isArray(m.tags) && m.tags.length ? (m.tags as any[]).join(", ") : "none"}</div>
              <div className="text-[11px] text-white/50">Linking: {m.relatedCategory || "-"} / {m.relatedProductKey || "-"}</div>
              <div className="text-[11px] text-white/50">Focal: ({m.focalX.toFixed(2)}, {m.focalY.toFixed(2)})</div>
              <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 font-mono text-[11px] text-white/60">
                Copy URL: {m.url}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
