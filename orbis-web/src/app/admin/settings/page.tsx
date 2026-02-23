import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { updateSettingsAction } from "@/app/admin/settings/actions";
import { HiddenJsonEditor } from "@/components/hidden-json-editor";
import { getSiteSettings } from "@/lib/settings";
import { Input } from "@/components/ui/input";

function pretty(obj: unknown) {
  return JSON.stringify(obj ?? {}, null, 2);
}

export default async function AdminSettings() {
  const s = await getSiteSettings();

  const theme = (s?.theme ?? {}) as Record<string, unknown>;
  const store = (s?.store ?? {}) as Record<string, unknown>;

  const themeJson = pretty(theme);
  const storeJson = pretty(store);

  async function jsonAction(formData: FormData) {
    "use server";
    const themeJson = String(formData.get("themeJson") ?? "{}");
    const storeJson = String(formData.get("storeJson") ?? "{}");
    await updateSettingsAction({ themeJson, storeJson });
  }

  async function quickAction(formData: FormData) {
    "use server";
    const nextTheme = {
      ...(theme as any),
      brandName: String(formData.get("brandName") ?? "").trim() || (theme as any).brandName,
      backgroundOverlay: String(formData.get("backgroundOverlay") ?? "").trim() || (theme as any).backgroundOverlay,
    };

    const nextStore = {
      ...(store as any),
      currencyName: String(formData.get("currencyName") ?? "USD").trim() || "USD",
      currencySymbol: String(formData.get("currencySymbol") ?? "$").trim() || "$",
      currencyCode: String(formData.get("currencyCode") ?? "USD").trim() || "USD",
      currencyOptions: [
        { code: "USD", symbol: "$", label: "USD" },
        { code: "EUR", symbol: "€", label: "EUR" },
        { code: "GBP", symbol: "£", label: "GBP" },
      ],
      complianceMode: String(formData.get("complianceMode") ?? (store as any).complianceMode ?? "block"),
    };

    await updateSettingsAction({ themeJson: JSON.stringify(nextTheme), storeJson: JSON.stringify(nextStore) });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Site Settings</div>
        <div className="mt-1 text-sm text-white/60">Brand, theme UI, currency, and compliance behavior. Infrastructure operations now live in /owner.</div>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="text-sm font-semibold text-white/85">Quick settings</div>
          <form action={quickAction} className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs text-white/60">Brand header text</div>
              <Input name="brandName" defaultValue={String((theme as any).brandName ?? "Orbis")} />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Background overlay</div>
              <Input name="backgroundOverlay" defaultValue={String((theme as any).backgroundOverlay ?? "rgba(2,6,23,0.72)")} />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Currency name</div>
              <Input name="currencyName" defaultValue={String((store as any).currencyName ?? "USD")} />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Currency symbol</div>
              <Input name="currencySymbol" defaultValue={String((store as any).currencySymbol ?? "$")} />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Currency code</div>
              <Input name="currencyCode" defaultValue={String((store as any).currencyCode ?? "USD")} />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Compliance mode</div>
              <select name="complianceMode" defaultValue={String((store as any).complianceMode ?? "block")} className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white">
                <option value="block">block</option>
                <option value="warn">warn</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <Button type="submit" variant="subtle">Save quick settings</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <div className="text-sm font-semibold text-white/85">Raw JSON settings</div>
          <form action={jsonAction} className="space-y-4">
            <HiddenJsonEditor name="themeJson" label="Theme JSON" defaultValue={themeJson} />
            <HiddenJsonEditor name="storeJson" label="Store JSON" defaultValue={storeJson} />
            <Button type="submit" variant="subtle">
              Save JSON settings
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
