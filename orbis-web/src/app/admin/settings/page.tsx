import { prisma } from "@/lib/db";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { updateSettingsAction } from "@/app/admin/settings/actions";
import { HiddenJsonEditor } from "@/components/hidden-json-editor";

function pretty(obj: unknown) {
  return JSON.stringify(obj ?? {}, null, 2);
}

export default async function AdminSettings() {
  const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });

  const themeJson = pretty(s?.theme ?? {});
  const storeJson = pretty(s?.store ?? {});

  async function action(formData: FormData) {
    "use server";
    const themeJson = String(formData.get("themeJson") ?? "{}");
    const storeJson = String(formData.get("storeJson") ?? "{}");
    await updateSettingsAction({ themeJson, storeJson });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Site Settings</div>
        <div className="mt-1 text-sm text-white/60">Branding, theme, and store behavior.</div>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <form action={action} className="space-y-4">
            <HiddenJsonEditor name="themeJson" label="Theme JSON" defaultValue={themeJson} />
            <HiddenJsonEditor name="storeJson" label="Store JSON" defaultValue={storeJson} />
            <Button type="submit" variant="subtle">
              Save settings
            </Button>
          </form>

          <div className="text-xs text-white/45">
            Tip: set <span className="font-mono">store.featuredKeys</span> to an array like{" "}
            <span className="font-mono">["rank_cumulus","rank_nimbus","rank_zenith"]</span> to control Home featured
            items.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
