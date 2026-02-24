import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";

export default async function StudioHome() {
  const [pages, media] = await Promise.all([
    prisma.page.count(),
    prisma.media.count(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Studio</div>
        <div className="mt-1 text-sm text-white/60">Edit store pages/panels directly: store home/category/package, policy, support.</div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent>
            <div className="text-sm text-white/60">Store pages/panels</div>
            <div className="mt-1 text-2xl font-semibold">{pages}</div>
            <div className="mt-3">
              <SmartLink href="/studio/pages" className="text-sm underline decoration-white/20">
                Manage store pages/panels
              </SmartLink>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <div className="text-sm text-white/60">Media</div>
            <div className="mt-1 text-2xl font-semibold">{media}</div>
            <div className="mt-3">
              <SmartLink href="/studio/media" className="text-sm underline decoration-white/20">
                Upload & browse
              </SmartLink>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <div className="text-sm text-white/60">Next steps</div>
            <div className="mt-1 text-sm text-white/70">
              Use per-page editors for commerce content. No blog/news workflow required.
            </div>
            <div className="mt-3">
              <SmartLink href="/admin/settings" className="text-sm underline decoration-white/20">
                Site settings
              </SmartLink>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="text-sm text-white/65">
          Tip: upload images in <span className="font-mono">Studio → Media</span>, then copy the URL into a block
          (e.g., a Hero block’s <span className="font-mono">imageUrl</span>).
        </CardContent>
      </Card>
    </div>
  );
}
