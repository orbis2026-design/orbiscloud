"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { CodeEditor } from "@/components/code-editor";
import { Button } from "@/components/ui/button";

export function AdminCodeEditorClient({
  filePath,
  initialContent,
  updatedAt,
  size,
  onSave,
}: {
  filePath: string;
  initialContent: string;
  updatedAt: string;
  size: number;
  onSave: (formData: FormData) => Promise<void>;
}) {
  const [content, setContent] = useState(initialContent);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    setContent(initialContent);
    setSaved(null);
  }, [filePath, initialContent]);

  const lineCount = useMemo(() => Math.max(1, content.split("\n").length), [content]);
  const charCount = useMemo(() => content.length, [content]);

  return (
    <form
      action={(formData) => {
        formData.set("filePath", filePath);
        formData.set("content", content);
        start(async () => {
          await onSave(formData);
          setSaved(new Date().toLocaleTimeString());
        });
      }}
      className="space-y-3"
    >
      <input type="hidden" name="filePath" value={filePath} />
      <input type="hidden" name="content" value={content} />

      <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
        <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1">{filePath}</span>
        <span>Lines: {lineCount}</span>
        <span>Chars: {charCount}</span>
        <span>Size: {Math.round(size / 1024)} KB</span>
        <span>Updated: {new Date(updatedAt).toLocaleString()}</span>
        {saved ? <span className="text-emerald-300">Saved at {saved}</span> : null}
      </div>

      <CodeEditor value={content} onChange={setContent} label="Source file" />

      <div className="flex gap-2">
        <Button type="submit" variant="subtle" disabled={pending}>
          {pending ? "Saving…" : "Save file"}
        </Button>
      </div>
    </form>
  );
}
