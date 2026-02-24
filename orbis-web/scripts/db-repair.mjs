#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const isWin = process.platform === "win32";
const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";

for (const file of [".env", ".env.local"]) {
  const envPath = resolve(process.cwd(), file);
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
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

const allowDbPushFallback = (process.env.ORBIS_DB_REPAIR_ALLOW_DB_PUSH ?? "true").trim().toLowerCase() !== "false";

run("Prisma client generate", ["prisma:generate"]);

const migrateOk = run("Prisma migrate deploy", ["prisma:deploy"], { allowFailure: true });
if (!migrateOk) {
  if (!allowDbPushFallback) {
    console.error("Prisma migrate deploy failed and ORBIS_DB_REPAIR_ALLOW_DB_PUSH=false; aborting.");
    process.exit(1);
  }

  console.warn("migrate deploy failed; attempting prisma db push fallback to repair missing tables/columns.");
  run("Prisma db push fallback", ["exec", "prisma", "db", "push"]);

  run("Prisma migrate deploy (post-repair verification)", ["prisma:deploy"]);
}

run("Prisma migrate status", ["exec", "prisma", "migrate", "status"], { allowFailure: true });
console.log("\nDatabase repair completed.");
