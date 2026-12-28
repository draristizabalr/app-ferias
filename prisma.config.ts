import "dotenv/config";
import path from "node:path";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { defineConfig } from "prisma/config";
import { resolveDatasource } from "./src/lib/datasource";

export default defineConfig({
  experimental: {
    adapter: true,
  },
  schema: path.join("prisma", "schema.prisma"),
  async adapter() {
    return new PrismaLibSQL(resolveDatasource(process.env));
  },
});
