import path from "node:path";

const PRISMA_SCHEMA_DIR = path.resolve(process.cwd(), "prisma");

export const LOCAL_DB_URL = `file:${path.join(PRISMA_SCHEMA_DIR, "dev.db")}`;

export type DatasourceConfig = {
  url: string;
  authToken?: string;
};

function firstNonEmpty(
  env: Record<string, string | undefined>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

// Prisma's SQLite connector resolves a relative file: URL against the schema
// directory; libSQL resolves it against process.cwd(). Normalize here so
// DATABASE_URL="file:./dev.db" keeps meaning prisma/dev.db.
function normalizeFileUrl(url: string): string {
  if (!url.startsWith("file:")) return url;
  const filePath = url.slice("file:".length);
  if (
    filePath === "" ||
    filePath.startsWith(":memory:") ||
    path.isAbsolute(filePath)
  ) {
    return url;
  }
  return `file:${path.resolve(PRISMA_SCHEMA_DIR, filePath)}`;
}

// Production (Vercel) points at a libSQL/Turso URL; locally and in tests the
// default stays prisma/dev.db unless DATABASE_URL overrides it.
export function resolveDatasource(
  env: Record<string, string | undefined> = process.env,
): DatasourceConfig {
  const url = normalizeFileUrl(
    firstNonEmpty(env, ["DATABASE_URL", "TURSO_DATABASE_URL"]) ?? LOCAL_DB_URL,
  );
  const authToken = firstNonEmpty(env, [
    "DATABASE_AUTH_TOKEN",
    "TURSO_AUTH_TOKEN",
  ]);
  return authToken ? { url, authToken } : { url };
}
