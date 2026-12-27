import { PrismaClient } from "@prisma/client";
import path from "node:path";

const DEFAULT_DB_URL = `file:${path.resolve(process.cwd(), "prisma", "dev.db")}`;

// DATABASE_URL may be provided by the environment (scripts, tests, deploy); local default is prisma/dev.db.
const datasourceUrl = process.env.DATABASE_URL ?? DEFAULT_DB_URL;

const globalForPrisma = globalThis as unknown as {
  __feriaPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.__feriaPrisma ?? new PrismaClient({ datasourceUrl });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__feriaPrisma = prisma;
}
