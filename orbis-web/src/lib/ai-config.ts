import { getSiteSettings } from "@/lib/settings";

export type AdminAiConfig = {
  provider: "openai" | "anthropic" | "gemini";
  model: string;
  apiKey: string;
  systemPrompt: string;
};

export async function getAdminAiConfig(): Promise<AdminAiConfig> {
  const settings = await getSiteSettings();
  const ai = ((settings.store as Record<string, unknown> | null)?.ai ?? {}) as Record<string, unknown>;

  return {
    provider: normalizeProvider(String(ai.provider ?? "openai")),
    model: String(ai.model ?? "gpt-4o-mini"),
    apiKey: String(ai.apiKey ?? ""),
    systemPrompt: String(ai.systemPrompt ?? "You are an admin coding assistant for a Minecraft Tebex webstore."),
  };
}

export function normalizeProvider(input: string): AdminAiConfig["provider"] {
  if (input === "anthropic" || input === "gemini" || input === "openai") return input;
  return "openai";
}
