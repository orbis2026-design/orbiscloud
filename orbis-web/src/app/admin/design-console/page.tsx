import { Card, CardContent } from "@/components/ui/card";
import { getSiteSettings } from "@/lib/settings";
import { getDesignConsoleConfig } from "@/lib/design-console";
import { DesignConsoleClient } from "@/components/design-console-client";
import { saveDesignConsoleAction } from "@/app/admin/design-console/actions";

export default async function AdminDesignConsolePage() {
  const settings = await getSiteSettings();
  const config = getDesignConsoleConfig(settings.theme as any);

  async function saveAction(formData: FormData) {
    "use server";
    const configJson = String(formData.get("configJson") ?? "{}");
    await saveDesignConsoleAction({ configJson });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Design Console</div>
        <div className="mt-1 text-sm text-white/60">No code editing. Admin-controlled visual tokens, motion budget, layout rails, and store UX controls.</div>
      </div>

      <Card>
        <CardContent>
          <DesignConsoleClient initial={config} onSave={saveAction} />
        </CardContent>
      </Card>
    </div>
  );
}
