const SCHEMA_MISSING_CODES = new Set(["P2021", "P2022"]);

type PrismaKnownErrorLike = {
  code?: unknown;
};

export function isMissingSchemaPrismaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as PrismaKnownErrorLike).code;
  return typeof code === "string" && SCHEMA_MISSING_CODES.has(code);
}
