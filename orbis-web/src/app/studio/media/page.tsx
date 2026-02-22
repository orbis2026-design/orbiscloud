import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { uploadMediaAction } from "@/app/studio/media/actions";

export default async function StudioMedia() {
  const media = await prisma.media.findMany({
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { id: true, url: true, mime: true, size: true, alt: true, createdAt: true },
  });

  async function upload(formData: FormData) {
    "use server";
    await uploadMediaAction(formData);
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Media</div>
        <div className="mt-1 text-sm text-white/60">Supports local filesystem uploads and S3/R2 object storage via environment config.</div>
      </div>

      <Card>
        <CardContent>
          <form action={upload} className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1 md:col-span-2">
              <div className="text-xs text-white/60">File</div>
              <input
                name="file"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                required
                className="block w-full cursor-pointer rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-sm file:text-white hover:bg-white/10"
              />
              <div className="text-[11px] text-white/40">png/jpg/webp/gif, max 3MB</div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Alt text</div>
              <Input name="alt" placeholder="optional" />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" variant="subtle">
                Upload
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {media.map((m) => (
          <Card key={m.id}>
            <CardContent className="space-y-2">
              <img src={m.url} alt={m.alt} className="h-40 w-full rounded-xl object-cover" loading="lazy" />
              <div className="text-xs text-white/55">{m.url}</div>
              <div className="flex items-center justify-between text-[11px] text-white/40">
                <span>{m.mime}</span>
                <span>{Math.round(m.size / 1024)} KB</span>
              </div>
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
