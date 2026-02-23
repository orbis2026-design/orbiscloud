"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Message = { role: "user" | "assistant"; content: string };

export function AdminAiConsoleClient() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const content = prompt.trim();
    if (!content || pending) return;

    setPending(true);
    setError(null);
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setPrompt("");

    try {
      const res = await fetch("/api/admin/ai-chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });

      const data = (await res.json()) as { output?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "AI request failed");

      setMessages((prev) => [...prev, { role: "assistant", content: data.output || "No output." }]);
    } catch (err: any) {
      setError(err?.message ?? "Request failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
        <div className="max-h-96 space-y-2 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="text-sm text-white/50">Ask the assistant for live coding ideas, refactors, copy, or CSS changes.</div>
          ) : (
            messages.map((m, index) => (
              <div key={index} className={`rounded-xl border px-3 py-2 text-sm whitespace-pre-wrap ${m.role === "user" ? "border-cyan-300/30 bg-cyan-300/10" : "border-fuchsia-300/30 bg-fuchsia-300/10"}`}>
                <div className="mb-1 text-[11px] uppercase tracking-wide text-white/50">{m.role}</div>
                <div>{m.content}</div>
              </div>
            ))
          )}
        </div>
      </div>

      <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} placeholder="Prompt: Build a neon hero for minecraft rank bundles..." />
      {error ? <div className="text-sm text-rose-300">{error}</div> : null}
      <Button onClick={send} disabled={pending}>{pending ? "Thinking…" : "Send"}</Button>
    </div>
  );
}
