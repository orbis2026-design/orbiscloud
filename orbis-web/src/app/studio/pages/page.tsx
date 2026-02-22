import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createPageAction } from "@/app/studio/pages/actions";

export default async function StudioPages() {
  const pages = await prisma.page.findMany({
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { id: true, slug: true, title: true, status: true, updatedAt: true },
  });

  async function createAction(formData: FormData) {
    "use server";
    const slug = String(formData.get("slug") ?? "");
    const title = String(formData.get("title") ?? "");
    const id = await createPageAction({ slug, title });
    // redirect to editor
    const { redirect } = await import("next/navigation");
    redirect(`/studio/pages/${id}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-semibold">Pages</div>
          <div className="mt-1 text-sm text-white/60">Drafts, publishing, and revisions.</div>
        </div>
      </div>

      <Card>
        <CardContent>
          <form action={createAction} className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <div className="text-xs text-white/60">Slug</div>
              <Input name="slug" placeholder="home" required />
              <div className="text-[11px] text-white/40">lowercase letters, numbers, hyphens</div>
            </div>
            <div className="space-y-1 md:col-span-2">
              <div className="text-xs text-white/60">Title</div>
              <Input name="title" placeholder="Home" required />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" variant="subtle">
                Create page
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {pages.map((p) => (
          <SmartLink key={p.id} href={`/studio/pages/${p.id}`} className="block">
            <Card className="hover:border-white/20 hover:bg-white/[0.06]">
              <CardContent className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold">{p.title}</div>
                  <div className="mt-0.5 text-xs text-white/50 font-mono">/{p.slug}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-white/60">{p.status}</div>
                  <div className="mt-0.5 text-[11px] text-white/40">
                    Updated {new Date(p.updatedAt).toLocaleString()}
                  </div>
                </div>
              </CardContent>
            </Card>
          </SmartLink>
        ))}
      </div>
    </div>
  );
}
