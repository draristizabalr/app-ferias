import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { PrismaClient } from "@prisma/client";
import { resolveDatasource } from "@/lib/datasource";

const globalForPrisma = globalThis as unknown as {
  __feriaPrisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaLibSQL(resolveDatasource());
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.__feriaPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__feriaPrisma = prisma;
}
