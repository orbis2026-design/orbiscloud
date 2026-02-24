import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createPageAction } from "@/app/studio/pages/actions";

const kindOptions = [
  { value: "STORE_HOME", label: "store_home" },
  { value: "STORE_CATEGORY", label: "store_category" },
  { value: "STORE_PACKAGE", label: "store_package" },
  { value: "POLICY", label: "policy" },
  { value: "SUPPORT", label: "support" },
] as const;

export default async function StudioPages() {
  const pages = await prisma.page.findMany({
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { id: true, slug: true, title: true, status: true, kind: true, updatedAt: true },
  });

  async function createAction(formData: FormData) {
    "use server";
    const slug = String(formData.get("slug") ?? "");
    const title = String(formData.get("title") ?? "");
    const kind = String(formData.get("kind") ?? "STORE_HOME") as any;
    const id = await createPageAction({ slug, title, kind });
    const { redirect } = await import("next/navigation");
    redirect(`/studio/pages/${id}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-semibold">Store pages/panels</div>
          <div className="mt-1 text-sm text-white/60">Unpublished changes, publishing, and revisions.</div>
        </div>
      </div>

      <Card>
        <CardContent>
          <form action={createAction} className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <div className="text-xs text-white/60">Slug</div>
              <Input name="slug" placeholder="store-home" required />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Title</div>
              <Input name="title" placeholder="Store Home" required />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Content model</div>
              <select name="kind" defaultValue="STORE_HOME" className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white">
                {kindOptions.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
            </div>
            <div className="md:self-end">
              <Button type="submit" variant="subtle">Create store page/panel</Button>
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
                  <div className="mt-0.5 text-xs text-white/50 font-mono">/{p.slug} · {p.kind}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-white/60">{p.status === "DRAFT" ? "UNPUBLISHED_CHANGES" : p.status}</div>
                  <div className="mt-0.5 text-[11px] text-white/40">Updated {new Date(p.updatedAt).toLocaleString()}</div>
                </div>
              </CardContent>
            </Card>
          </SmartLink>
        ))}
      </div>
    </div>
  );
}
