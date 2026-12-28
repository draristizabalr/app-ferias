import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";

export interface TestDb {
  url: string;
  prisma: PrismaClient;
}

let pending: Promise<TestDb> | null = null;

// Comparte una única base temporal entre los archivos de tests que usan el
// singleton `@/lib/db`: Bun cachea el módulo y su PrismaClient entre archivos.
export function getTestDb(): Promise<TestDb> {
  pending ??= init();
  return pending;
}

async function init(): Promise<TestDb> {
  const tmp = mkdtempSync(path.join(tmpdir(), "feria-test-db-"));
  const url = `file:${path.join(tmp, "test.db")}`;
  process.env.DATABASE_URL = url;

  const push = Bun.spawnSync({
    cmd: [process.execPath, "prisma/push.ts"],
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url },
    stdout: "pipe",
    stderr: "pipe",
  });
  if (push.exitCode !== 0) {
    throw new Error(`prisma/push.ts falló: ${push.stderr.toString()}`);
  }

  process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));
  const db = await import("@/lib/db");
  return { url, prisma: db.prisma };
}
