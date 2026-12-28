import { createClient } from "@libsql/client";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveDatasource } from "../src/lib/datasource";

const SCHEMA_PATH = path.join("prisma", "schema.prisma");

type ExpectedObject = { name: string; sql: string };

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

// Every object the datamodel generates, so the verification covers the whole
// schema. The generated DDL is plain CREATE statements without embedded
// semicolons, so splitting on them keeps each object addressable.
function expectedObjects(ddl: string): ExpectedObject[] {
  return ddl
    .split(";")
    .map((statement) =>
      statement
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter(Boolean)
    .map((sql) => {
      const match = /CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+"([^"]+)"/i.exec(
        sql,
      );
      if (match === null) throw new Error(`DDL inesperado: ${sql}`);
      return { name: match[1]!, sql };
    });
}

async function liveObjects(
  client: ReturnType<typeof createClient>,
): Promise<Map<string, string>> {
  const res = await client.execute(
    "SELECT name, sql FROM sqlite_master WHERE type IN ('table', 'index')",
  );
  return new Map(
    res.rows.map((row) => [String(row.name), String(row.sql ?? "")]),
  );
}

// `prisma db push` cannot reach a libsql:// database (Prisma's SQLite connector
// rejects the protocol), so schema creation and verification go through the
// same libSQL client the app uses.
async function main() {
  const ddl = renderSchemaSql();
  const expected = expectedObjects(ddl);
  const { url, authToken } = resolveDatasource(process.env);
  const client = createClient(authToken ? { url, authToken } : { url });
  try {
    const live = await liveObjects(client);
    const divergent = expected.filter(
      (object) =>
        live.has(object.name) &&
        norm(live.get(object.name)!) !== norm(object.sql),
    );
    if (divergent.length > 0) {
      console.error(
        `El schema en ${url} no coincide con prisma/schema.prisma: ${divergent
          .map((object) => object.name)
          .join(", ")}`,
      );
      process.exitCode = 1;
      return;
    }

    const missing = expected.filter((object) => !live.has(object.name));
    if (missing.length === 0) {
      console.log(`Schema al día en ${url}`);
      return;
    }

    // batch runs the missing DDL inside one transaction, so an interrupted or
    // failed apply leaves nothing half-created and a retry re-applies only what
    // is still missing.
    await client.batch(
      missing.map((object) => object.sql),
      "write",
    );

    const after = await liveObjects(client);
    const pending = expected.filter(
      (object) =>
        after.get(object.name) === undefined ||
        norm(after.get(object.name)!) !== norm(object.sql),
    );
    if (pending.length > 0) {
      console.error(
        `El schema aplicado en ${url} no coincide con prisma/schema.prisma: ${pending
          .map((object) => object.name)
          .join(", ")}`,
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
