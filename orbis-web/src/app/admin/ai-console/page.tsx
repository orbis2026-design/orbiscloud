import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getAdminAiConfig } from "@/lib/ai-config";
import { saveAiConfigAction } from "@/app/admin/ai-console/actions";
import { AdminAiConsoleClient } from "@/components/admin-ai-console-client";

export default async function AdminAiConsolePage() {
  const config = await getAdminAiConfig();

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">AI Console</div>
        <div className="mt-1 text-sm text-white/60">Configure provider/model/api key and chat for live coding from the admin panel.</div>
      </div>

      <Card>
        <CardContent>
          <form action={saveAiConfigAction} className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs text-white/60">Provider</div>
              <select name="provider" defaultValue={config.provider} className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white">
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="gemini">Gemini</option>
              </select>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-white/60">Model</div>
              <Input name="model" defaultValue={config.model} placeholder="gpt-4o-mini / claude-3-5-sonnet-latest / gemini-1.5-pro" />
            </div>
            <div className="space-y-1 md:col-span-2">
              <div className="text-xs text-white/60">API key</div>
              <Input name="apiKey" defaultValue={config.apiKey} type="password" placeholder="sk-..." />
            </div>
            <div className="space-y-1 md:col-span-2">
              <div className="text-xs text-white/60">System prompt</div>
              <Textarea name="systemPrompt" rows={5} defaultValue={config.systemPrompt} />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" variant="subtle">Save AI config</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <AdminAiConsoleClient />
        </CardContent>
      </Card>
    </div>
  );
}
