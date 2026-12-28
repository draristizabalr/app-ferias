import { describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const pushTo = (url: string) =>
  Bun.spawnSync({
    cmd: [process.execPath, "prisma/push.ts"],
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url, TURSO_DATABASE_URL: "" },
    stdout: "pipe",
    stderr: "pipe",
  });

const withTempDb = async (
  run: (url: string) => Promise<void> | void,
): Promise<void> => {
  const dir = mkdtempSync(path.join(tmpdir(), "feria-push-"));
  try {
    await run(`file:${path.join(dir, "test.db")}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe("prisma/push.ts", () => {
  it("aplica el schema en una base vacía y lo reporta como aplicado", async () => {
    await withTempDb(async (url) => {
      const run = pushTo(url);
      expect(run.exitCode).toBe(0);
      expect(run.stdout.toString()).toContain("aplicado");

      const client = createClient({ url });
      const res = await client.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table'",
      );
      client.close();
      const tables = res.rows.map((row) => String(row.name));
      expect(tables).toContain("FeriaState");
      expect(tables).toContain("User");
      expect(tables).toContain("StateChange");
    });
  });

  it("reconoce la base ya migrada sin reportar cambios", async () => {
    await withTempDb((url) => {
      expect(pushTo(url).exitCode).toBe(0);
      const again = pushTo(url);
      expect(again.exitCode).toBe(0);
      expect(again.stdout.toString()).toContain("al día");
    });
  });

  it("falla tanto con una tabla divergente como con un objeto faltante", async () => {
    await withTempDb(async (url) => {
      const client = createClient({ url });
      await client.execute('CREATE TABLE "FeriaState" ("id" TEXT PRIMARY KEY)');
      client.close();
      const run = pushTo(url);
      expect(run.exitCode).not.toBe(0);
      expect(run.stderr.toString()).toContain("no coincide");
    });
  });
});
