import fs from "node:fs/promises";
import path from "node:path";

const BLOCKED_DIRS = new Set(["node_modules", ".next", ".git", "dist", "build"]);
const ALLOWED_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".css",
  ".md",
  ".yml",
  ".yaml",
  ".toml",
  ".sql",
  ".prisma",
  ".env",
]);

export type SourceTreeNode = {
  type: "dir" | "file";
  name: string;
  relPath: string;
  children?: SourceTreeNode[];
};

function projectRoot() {
  return path.resolve(process.cwd());
}

function resolveSafePath(relPath: string) {
  const clean = relPath.replaceAll("\\", "/").replace(/^\/+/, "");
  const abs = path.resolve(projectRoot(), clean);
  if (!abs.startsWith(projectRoot())) {
    throw new Error("Invalid path");
  }
  return abs;
}

function isAllowedFile(relPath: string) {
  const ext = path.extname(relPath).toLowerCase();
  return ALLOWED_EXT.has(ext);
}

export async function listSourceTree(): Promise<SourceTreeNode[]> {
  const roots = ["src", "prisma", "scripts", "README.md", "CONFIG.md", "COMMANDS.md", "CHANGELOG.md", "SCHEDULING.md", "next.config.ts", "package.json", "tsconfig.json"];

  async function walk(relPath: string, depth: number): Promise<SourceTreeNode | null> {
    const abs = resolveSafePath(relPath);
    const stat = await fs.stat(abs).catch(() => null);
    if (!stat) return null;

    const name = path.basename(relPath);
    if (stat.isFile()) {
      if (!isAllowedFile(relPath) && !name.endsWith(".md")) return null;
      return { type: "file", name, relPath };
    }

    if (!stat.isDirectory()) return null;
    if (BLOCKED_DIRS.has(name)) return null;

    if (depth > 4) return { type: "dir", name, relPath, children: [] };

    const entries = await fs.readdir(abs, { withFileTypes: true });
    const children: SourceTreeNode[] = [];
    for (const e of entries) {
      if (e.name.startsWith(".")) continue;
      const childRel = path.posix.join(relPath, e.name);
      const child = await walk(childRel, depth + 1);
      if (child) children.push(child);
    }

    children.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));

    return { type: "dir", name, relPath, children };
  }

  const nodes: SourceTreeNode[] = [];
  for (const rel of roots) {
    const node = await walk(rel, 0);
    if (node) nodes.push(node);
  }
  return nodes;
}

export async function readSourceFile(relPath: string) {
  const abs = resolveSafePath(relPath);
  const stat = await fs.stat(abs);
  if (!stat.isFile()) throw new Error("Not a file");
  if (stat.size > 512_000) throw new Error("File too large for browser editor");
  if (!isAllowedFile(relPath) && !relPath.endsWith(".md")) throw new Error("File type not allowed");

  const content = await fs.readFile(abs, "utf8");
  return { content, size: stat.size, updatedAt: stat.mtime.toISOString() };
}

export async function writeSourceFile(relPath: string, content: string) {
  const abs = resolveSafePath(relPath);
  const stat = await fs.stat(abs);
  if (!stat.isFile()) throw new Error("Not a file");
  if (!isAllowedFile(relPath) && !relPath.endsWith(".md")) throw new Error("File type not allowed");
  if (Buffer.byteLength(content, "utf8") > 512_000) throw new Error("File too large");

  await fs.writeFile(abs, content, "utf8");
}
