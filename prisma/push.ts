import { createClient } from "@libsql/client";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveDatasource } from "../src/lib/datasource";

const SCHEMA_PATH = path.join("prisma", "schema.prisma");
const TABLE = "FeriaState";

function renderSchemaSql(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "feria-push-"));
  const sqlFile = path.join(dir, "schema.sql");
  try {
    const diff = Bun.spawnSync({
      cmd: [
        "bunx",
        "prisma",
        "migrate",
        "diff",
        "--from-empty",
        "--to-schema-datamodel",
        SCHEMA_PATH,
        "--script",
        "--output",
        sqlFile,
      ],
      stdout: "pipe",
      stderr: "pipe",
    });
    if (diff.exitCode !== 0) {
      throw new Error(`prisma migrate diff falló: ${diff.stderr.toString()}`);
    }
    return readFileSync(sqlFile, "utf8").trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const norm = (sql: string) => sql.replace(/\s+/g, " ").trim().toLowerCase();

// `prisma db push` cannot reach a libsql:// database (Prisma's SQLite connector
// rejects the protocol), so schema creation goes through the same libSQL client
// the app uses.
async function main() {
  const ddl = renderSchemaSql();
  const { url, authToken } = resolveDatasource(process.env);
  const client = createClient(authToken ? { url, authToken } : { url });
  try {
    const start = ddl.indexOf(`CREATE TABLE "${TABLE}"`);
    const expected = ddl.slice(start, ddl.indexOf(";", start));
    const live = await client.execute({
      sql: "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?",
      args: [TABLE],
    });
    const current = live.rows.length > 0 ? String(live.rows[0].sql ?? "") : "";
    if (current !== "" && norm(current) !== norm(expected)) {
      console.error(
        `La tabla ${TABLE} en ${url} no coincide con prisma/schema.prisma`,
      );
      process.exitCode = 1;
      return;
    }
    if (current !== "") {
      console.log(`Schema al día en ${url}`);
      return;
    }
    await client.executeMultiple(`${expected};`);
    const applied = await client.execute({
      sql: "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?",
      args: [TABLE],
    });
    if (norm(String(applied.rows[0]?.sql ?? "")) !== norm(expected)) {
      console.error(
        `El schema aplicado en ${url} no coincide con prisma/schema.prisma`,
      );
      process.exitCode = 1;
      return;
    }
    console.log(`Schema aplicado en ${url}`);
  } finally {
    client.close();
  }
}

await main();
