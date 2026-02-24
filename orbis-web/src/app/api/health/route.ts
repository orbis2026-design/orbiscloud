import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isMissingSchemaPrismaError } from "@/lib/prisma-guards";

const REQUIRED_TABLES = ["MfaMethod", "PrivilegeSession"] as const;

async function checkRequiredTables() {
  const tableChecks = await Promise.all(
    REQUIRED_TABLES.map(async (table) => {
      try {
        await prisma.$queryRawUnsafe(`SELECT 1 FROM \"${table}\" LIMIT 1`);
        return { table, ready: true as const };
      } catch (error) {
        if (isMissingSchemaPrismaError(error)) {
          return { table, ready: false as const, reason: "missing_schema" as const };
        }
        return { table, ready: false as const, reason: "query_failed" as const };
      }
    }),
  );

  const missingRequiredTables = tableChecks
    .filter((entry) => !entry.ready)
    .map((entry) => ({ table: entry.table, reason: entry.reason }));

  return {
    tableChecks,
    missingRequiredTables,
    ready: missingRequiredTables.length === 0,
  };
}

export async function GET() {
  const ts = Date.now();
  const readiness = await checkRequiredTables();

  return NextResponse.json(
    {
      ok: readiness.ready,
      ts,
      readiness: {
        requiredTables: readiness.tableChecks,
      },
    },
    { status: readiness.ready ? 200 : 503 },
  );
}
