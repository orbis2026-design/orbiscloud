#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const isWin = process.platform === "win32";
const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";

for (const file of [".env", ".env.local"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) {
    continue;
  }
  process.loadEnvFile(envPath);
}

function run(step, args, { allowFailure = false } = {}) {
  console.log(`\n==> ${step}`);
  const result = spawnSync(pnpmCmd, args, { stdio: "inherit", env: process.env });
  if (result.status !== 0 && !allowFailure) {
    process.exit(result.status ?? 1);
  }
  return result.status === 0;
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env and set DATABASE_URL first.");
  process.exit(1);
}

run("Prisma client generate", ["prisma:generate"]);

const migrateOk = run("Prisma migrate deploy", ["prisma:deploy"], { allowFailure: true });
if (!migrateOk) {
  console.warn("migrate deploy failed; attempting prisma db push as a first-run fallback.");
  run("Prisma db push fallback", ["exec", "prisma", "db", "push"]);
}

run("Seed database", ["db:seed"]);
console.log("\nDatabase first-run setup complete.");
