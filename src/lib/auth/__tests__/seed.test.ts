import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { verifyPassword } from "@/lib/auth/password";

let tmp: string;
let url: string;

function runSeed(env: Record<string, string>) {
  const result = Bun.spawnSync({
    cmd: [process.execPath, "prisma/seed.ts"],
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(`prisma/seed.ts falló: ${result.stderr.toString()}`);
  }
  return result.stdout.toString();
}

function pushSchema() {
  const result = Bun.spawnSync({
    cmd: [process.execPath, "prisma/push.ts"],
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url },
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(`prisma/push.ts falló: ${result.stderr.toString()}`);
  }
}

async function rows(sql: string) {
  const client = createClient({ url });
  try {
    return (await client.execute(sql)).rows;
  } finally {
    client.close();
  }
}

beforeAll(() => {
  tmp = mkdtempSync(path.join(tmpdir(), "feria-seed-"));
  url = `file:${path.join(tmp, "seed.db")}`;
  pushSchema();
});

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe("prisma/seed.ts", () => {
  it("crea el usuario ADMIN inicial con la contraseña hasheada y el estado semilla", async () => {
    const stdout = runSeed({
      ADMIN_USERNAME: "",
      ADMIN_PASSWORD: "",
      JWT_SECRET: "x",
    });
    expect(stdout.trim()).toBe(
      "Base sembrada: 21 requisitos, 84 expedientes maestros (version v3_jerarquico)",
    );

    const users = await rows(
      "SELECT id, username, passwordHash, role FROM User",
    );
    expect(users).toHaveLength(1);
    expect(users[0]!.username).toBe("admin");
    expect(users[0]!.role).toBe("ADMIN");
    const hash = String(users[0]!.passwordHash);
    expect(hash).not.toBe("E&M!cVV%");
    expect(await verifyPassword("E&M!cVV%", hash)).toBe(true);

    const states = await rows("SELECT id FROM FeriaState");
    expect(states).toHaveLength(1);
    const changes = await rows("SELECT username, action FROM StateChange");
    expect(changes).toHaveLength(1);
    expect(changes[0]!.username).toBe("admin");
    expect(changes[0]!.action).toBe("SEED");
  });

  it("es idempotente: no duplica usuarios ni pisa la contraseña existente", async () => {
    runSeed({ ADMIN_USERNAME: "admin", ADMIN_PASSWORD: "otra-clave" });

    const users = await rows("SELECT username, passwordHash FROM User");
    expect(users).toHaveLength(1);
    expect(
      await verifyPassword("E&M!cVV%", String(users[0]!.passwordHash)),
    ).toBe(true);
    expect(
      await verifyPassword("otra-clave", String(users[0]!.passwordHash)),
    ).toBe(false);
  });

  it("respeta ADMIN_USERNAME y ADMIN_PASSWORD del entorno al crear la cuenta", async () => {
    const otherTmp = mkdtempSync(path.join(tmpdir(), "feria-seed-env-"));
    const otherUrl = `file:${path.join(otherTmp, "seed.db")}`;
    try {
      const push = Bun.spawnSync({
        cmd: [process.execPath, "prisma/push.ts"],
        cwd: process.cwd(),
        env: { ...process.env, DATABASE_URL: otherUrl },
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(push.exitCode).toBe(0);
      const seed = Bun.spawnSync({
        cmd: [process.execPath, "prisma/seed.ts"],
        cwd: process.cwd(),
        env: {
          ...process.env,
          DATABASE_URL: otherUrl,
          ADMIN_USERNAME: "supervisor",
          ADMIN_PASSWORD: "clave-larga",
        },
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(seed.exitCode).toBe(0);

      const client = createClient({ url: otherUrl });
      try {
        const res = await client.execute(
          "SELECT username, passwordHash FROM User",
        );
        expect(res.rows).toHaveLength(1);
        expect(res.rows[0]!.username).toBe("supervisor");
        expect(
          await verifyPassword(
            "clave-larga",
            String(res.rows[0]!.passwordHash),
          ),
        ).toBe(true);
        const changes = await client.execute(
          "SELECT username, action FROM StateChange",
        );
        expect(changes.rows).toHaveLength(1);
        expect(changes.rows[0]!.username).toBe("supervisor");
        expect(changes.rows[0]!.action).toBe("SEED");
      } finally {
        client.close();
      }
    } finally {
      rmSync(otherTmp, { recursive: true, force: true });
    }
  });
});
