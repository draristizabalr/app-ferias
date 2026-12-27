import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createAuthToken } from "@/lib/auth/jwt";
import { createInitialState } from "@/lib/feria/defaults";

type PrismaLike = { $disconnect(): Promise<void> };
type Handlers = {
  stateRoute: typeof import("@/app/api/state/route");
  resetRoute: typeof import("@/app/api/state/reset/route");
  disconnect: () => Promise<void>;
};

let tmp: string;
let h: Handlers;
let revision = "";
let token = "";

const authHeaders = () => ({ authorization: `Bearer ${token}` });

const putHeaders = (extra: Record<string, string> = {}) => ({
  "content-type": "application/json",
  ...authHeaders(),
  "if-match": revision,
  ...extra,
});

const putRaw = (body: string, headers: Record<string, string> = putHeaders()) =>
  h.stateRoute.PUT(
    new Request("http://localhost/api/state", {
      method: "PUT",
      headers,
      body,
    }),
  );

const putState = async (payload: unknown) => {
  if (!revision) revision = (await (await getState()).json()).updatedAt;
  const res = await putRaw(JSON.stringify(payload));
  if (res.ok) revision = (await res.clone().json()).updatedAt;
  return res;
};

const RESET_BODY = { confirm: "RESET" };

const postReset = (
  headers: Record<string, string> = authHeaders(),
  body: unknown = RESET_BODY,
) =>
  h.resetRoute.POST(
    new Request("http://localhost/api/state/reset", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );

const requestState = (headers: Record<string, string> = authHeaders()) =>
  h.stateRoute.GET(
    new Request("http://localhost/api/state", { method: "GET", headers }),
  );

const getState = () => requestState();

beforeAll(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "feria-state-"));
  const url = `file:${path.join(tmp, "test.db")}`;
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = "state-test-secret";

  const push = Bun.spawnSync({
    cmd: ["bunx", "prisma", "db", "push", "--skip-generate"],
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url },
    stdout: "pipe",
    stderr: "pipe",
  });
  if (push.exitCode !== 0) {
    throw new Error(`prisma db push falló: ${push.stderr.toString()}`);
  }

  const [stateRoute, resetRoute, db] = await Promise.all([
    import("@/app/api/state/route"),
    import("@/app/api/state/reset/route"),
    import("@/lib/db"),
  ]);
  token = createAuthToken("admin");
  h = {
    stateRoute,
    resetRoute,
    disconnect: async () => {
      await (db.prisma as unknown as PrismaLike).$disconnect();
    },
  };
});

afterAll(async () => {
  await h.disconnect();
  rmSync(tmp, { recursive: true, force: true });
});

describe("GET /api/state", () => {
  it("exige JWT válido (401 sin Authorization)", async () => {
    const cases: Record<string, string>[] = [
      {},
      { authorization: "Bearer token-invalido" },
    ];
    for (const headers of cases) {
      const res = await requestState(headers);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "No autorizado" });
    }
  });

  it("inicializa la base con el estado semilla cuando está vacía", async () => {
    const res = await getState();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.catalog).toHaveLength(21);
    expect(json.masters).toHaveLength(84);
    expect(json.decreto.estado).toBe("espera");
    expect(json.version).toBe("v3_jerarquico");
    expect(typeof json.updatedAt).toBe("string");
  });
});

describe("PUT /api/state", () => {
  it("persiste un estado válido y GET devuelve la modificación", async () => {
    const base = createInitialState();
    const modified = {
      ...base,
      masters: base.masters.map((m, index) =>
        index === 0 ? { ...m, nombre: "Escenario Modificado" } : m,
      ),
      decreto: { ...base.decreto, estado: "firmado", numero: "Decreto 123" },
    };

    const put = await putState(modified);
    expect(put.status).toBe(200);
    const saved = await put.json();
    expect(saved.decreto).toMatchObject({
      estado: "firmado",
      numero: "Decreto 123",
    });

    const get = await getState();
    const persisted = await get.json();
    expect(persisted.masters[0].nombre).toBe("Escenario Modificado");
    expect(persisted.decreto.estado).toBe("firmado");
  });

  it("rechaza JSON malformado sin tocar el estado guardado", async () => {
    const res = await putRaw("{esto no es json");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "JSON inválido" });

    const persisted = await (await getState()).json();
    expect(persisted.masters[0].nombre).toBe("Escenario Modificado");
  });

  it("rechaza un estado inválido (masters no es arreglo) y no persiste cambios", async () => {
    const base = createInitialState();
    const res = await putState({ ...base, masters: "no-es-arreglo" });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Estado inválido");
    expect(Array.isArray(body.issues)).toBe(true);
    expect(body.issues.join(" ")).toContain("masters");

    const persisted = await (await getState()).json();
    expect(persisted.masters[0].nombre).toBe("Escenario Modificado");
  });

  it("rechaza ids de maestro duplicados", async () => {
    const base = createInitialState();
    const dup = { ...base, masters: [...base.masters, { ...base.masters[0] }] };
    const res = await putState(dup);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.issues.join(" ")).toContain("Maestro duplicado");

    const persisted = await (await getState()).json();
    expect(persisted.masters).toHaveLength(84);
  });

  it("rechaza un hijo cuyo parentId no coincide con el maestro", async () => {
    const base = createInitialState();
    const withChild = base.masters.find((m) => m.hijos.length > 0);
    expect(withChild).toBeDefined();
    const broken = {
      ...base,
      masters: base.masters.map((m) =>
        m.id === withChild!.id
          ? { ...m, hijos: m.hijos.map((c) => ({ ...c, parentId: "M-999" })) }
          : m,
      ),
    };
    const res = await putState(broken);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.issues.join(" ")).toContain("parentId");

    const persisted = await (await getState()).json();
    expect(
      persisted.masters.find((m: { id: string }) => m.id === withChild!.id)
        .hijos[0].parentId,
    ).toBe(withChild!.id);
  });

  it("rechaza un estado de requisito fuera del ciclo permitido", async () => {
    const base = createInitialState();
    const broken = {
      ...base,
      masters: base.masters.map((m, index) =>
        index === 0
          ? {
              ...m,
              requisitos: {
                ...m.requisitos,
                R01: { ...m.requisitos.R01, estado: "inventado" },
              },
            }
          : m,
      ),
    };
    const res = await putState(broken);
    expect(res.status).toBe(400);
    const persisted = await (await getState()).json();
    expect(persisted.masters[0].requisitos.R01.estado).toBe(
      base.masters[0].requisitos.R01.estado,
    );
  });
});

describe("POST /api/state/reset", () => {
  it("restaura la base semilla y limpia las modificaciones", async () => {
    const res = await postReset(authHeaders());
    expect(res.status).toBe(200);
    const fresh = await res.json();
    expect(fresh.masters).toHaveLength(84);
    expect(fresh.masters[0].nombre).toBe("Bulevares Experiencia ILC");
    expect(fresh.decreto.estado).toBe("espera");

    const persisted = await (await getState()).json();
    expect(persisted.masters[0].nombre).toBe("Bulevares Experiencia ILC");
  });
});

describe("protección de la API", () => {
  it("rechaza mutaciones sin token (401) y sin If-Match (428)", async () => {
    const body = JSON.stringify(createInitialState());
    const json = { "content-type": "application/json" };
    const noAuth = await putRaw(body, { ...json, "if-match": revision });
    expect(noAuth.status).toBe(401);
    const badAuth = await putRaw(body, {
      ...json,
      authorization: "Bearer token-invalido",
      "if-match": revision,
    });
    expect(badAuth.status).toBe(401);
    const noIfMatch = await putRaw(body, {
      ...json,
      ...authHeaders(),
    });
    expect(noIfMatch.status).toBe(428);
  });

  it("rechaza PUT con If-Match vencido (409) sin sobrescribir", async () => {
    const base = createInitialState();
    const stale = { ...base, decreto: { ...base.decreto, numero: "Viejo" } };
    const staleHeaders = putHeaders({ "if-match": "2020-01-01T00:00:00.000Z" });
    const res = await putRaw(JSON.stringify(stale), staleHeaders);
    expect(res.status).toBe(409);
    const persisted = await (await getState()).json();
    expect(persisted.decreto.numero).not.toBe("Viejo");
  });

  it("protege el reset con token y confirmación explícita", async () => {
    const noConfirm = await postReset(authHeaders(), {});
    const noAuth = await postReset({});
    expect([noAuth.status, noConfirm.status]).toEqual([401, 400]);
    const persisted = await (await getState()).json();
    expect(persisted.masters).toHaveLength(84);
  });
});
