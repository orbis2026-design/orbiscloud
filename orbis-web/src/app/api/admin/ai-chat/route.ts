import { NextResponse } from "next/server";
import { generateText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { requireOwnerStepUp, requireRole } from "@/lib/session";
import { getAdminAiConfig } from "@/lib/ai-config";

export async function POST(req: Request) {
  try {
    await requireRole(["ADMIN"]);
    await requireOwnerStepUp({ scope: "OWNER" });
    const body = (await req.json()) as { messages?: Array<{ role?: string; content?: string }> };
    const transcript = (body.messages ?? [])
      .slice(-12)
      .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${String(m.content ?? "")}`)
      .join("\n");

    const config = await getAdminAiConfig();
    if (!config.apiKey) {
      return NextResponse.json({ error: "Missing API key in admin AI config." }, { status: 400 });
    }

    let model: any;
    if (config.provider === "anthropic") {
      const anthropic = createAnthropic({ apiKey: config.apiKey });
      model = anthropic(config.model);
    } else if (config.provider === "gemini") {
      const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
      model = google(config.model);
    } else {
      const openai = createOpenAI({ apiKey: config.apiKey });
      model = openai(config.model);
    }

    const result = await generateText({
      model,
      system: config.systemPrompt,
      prompt: transcript || "Provide an initial greeting for the admin AI console.",
      maxTokens: 900,
    });

    return NextResponse.json({ output: result.text });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? "AI request failed." }, { status: 500 });
  }
}
