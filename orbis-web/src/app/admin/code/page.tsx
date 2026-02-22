import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { listSourceTree, readSourceFile, type SourceTreeNode } from "@/lib/source-editor";
import { saveSourceFileAction } from "@/app/admin/code/actions";
import { AdminCodeEditorClient } from "@/components/admin-code-editor-client";

function flattenFiles(nodes: SourceTreeNode[], out: string[] = []) {
  for (const n of nodes) {
    if (n.type === "file") out.push(n.relPath);
    if (n.type === "dir" && n.children?.length) flattenFiles(n.children, out);
  }
  return out;
}

function Tree({ nodes, selected }: { nodes: SourceTreeNode[]; selected?: string }) {
  return (
    <ul className="space-y-1">
      {nodes.map((node) => (
        <li key={node.relPath}>
          {node.type === "dir" ? (
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-white/45">{node.name}</div>
              <div className="ml-3 border-l border-white/10 pl-3">
                <Tree nodes={node.children ?? []} selected={selected} />
              </div>
            </div>
          ) : (
            <SmartLink
              href={`/admin/code?file=${encodeURIComponent(node.relPath)}`}
              className={
                node.relPath === selected
                  ? "block rounded-lg border border-sky-300/30 bg-sky-300/10 px-2 py-1 text-xs text-sky-100"
                  : "block rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs text-white/75 hover:bg-white/10"
              }
            >
              {node.name}
            </SmartLink>
          )}
        </li>
      ))}
    </ul>
  );
}

export default async function AdminCodePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tree = await listSourceTree();
  const files = flattenFiles(tree);
  const sp = await searchParams;
  const file = typeof sp.file === "string" ? sp.file : files[0];

  let content = "";
  let updatedAt = new Date().toISOString();
  let size = 0;
  let error: string | null = null;

  if (file) {
    try {
      const read = await readSourceFile(file);
      content = read.content;
      updatedAt = read.updatedAt;
      size = read.size;
    } catch (e) {
      error = e instanceof Error ? e.message : "Failed to read file";
    }
  }

  async function saveAction(formData: FormData) {
    "use server";
    const filePath = String(formData.get("filePath") ?? "");
    const nextContent = String(formData.get("content") ?? "");
    await saveSourceFileAction({ filePath, content: nextContent });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-2xl font-semibold">Admin Code Editor</div>
        <div className="mt-1 text-sm text-white/60">
          In-browser source editing for website backend files with directory viewer, line counters, and quick save.
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[320px_minmax(0,1fr)]">
        <Card>
          <CardContent className="max-h-[720px] overflow-auto">
            <Tree nodes={tree} selected={file} />
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            {!file ? (
              <div className="text-sm text-white/60">No editable files found.</div>
            ) : error ? (
              <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-100">{error}</div>
            ) : (
              <AdminCodeEditorClient
                key={file}
                filePath={file}
                initialContent={content}
                updatedAt={updatedAt}
                size={size}
                onSave={saveAction}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
