import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";
import { createAuthToken, verifyAuthToken } from "@/lib/auth/jwt";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getTestDb } from "@/lib/__tests__/test-db";

type PrismaLike = {
  user: {
    findUnique(args: unknown): Promise<unknown>;
    create(args: unknown): Promise<{ id: string }>;
  };
};

let login: typeof import("@/app/api/auth/login/route").POST;
let me: typeof import("@/app/api/auth/me/route").GET;
let prisma: PrismaLike;
let adminId = "";

const originalEnv = {
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  JWT_SECRET: process.env.JWT_SECRET,
};

beforeAll(async () => {
  const db = await getTestDb();
  const [loginRoute, meRoute] = await Promise.all([
    import("@/app/api/auth/login/route"),
    import("@/app/api/auth/me/route"),
  ]);
  login = loginRoute.POST;
  me = meRoute.GET;
  prisma = db.prisma as unknown as PrismaLike;

  const created = await prisma.user.create({
    data: {
      username: "admin",
      passwordHash: await hashPassword("E&M!cVV%"),
      role: "ADMIN",
    },
  });
  adminId = created.id;
});

beforeEach(() => {
  process.env.JWT_SECRET = "route-test-secret";
});

afterAll(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const loginPost = (body: unknown) =>
  login(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const meGet = (headers: Record<string, string> = {}) =>
  me(
    new Request("http://localhost/api/auth/me", {
      method: "GET",
      headers,
    }),
  );

describe("POST /api/auth/login", () => {
  it("emite un JWT válido para el usuario guardado en la base", async () => {
    const res = await loginPost({ username: "admin", password: "E&M!cVV%" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toEqual({ username: "admin", role: "ADMIN" });
    expect(typeof body.token).toBe("string");
    expect(body.expiresIn).toBe(60 * 60 * 8);
    const payload = verifyAuthToken(body.token);
    expect(payload).toMatchObject({
      sub: "admin",
      username: "admin",
      role: "ADMIN",
      uid: adminId,
    });
  });

  it("rechaza credenciales inválidas con 401 sin emitir token", async () => {
    for (const creds of [
      { username: "admin", password: "incorrecta" },
      { username: "otro", password: "E&M!cVV%" },
      { username: "admin", password: "e&m!cvv%" },
    ]) {
      const res = await loginPost(creds);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Credenciales inválidas" });
    }
  });

  it("no guarda la contraseña en texto plano en la base", async () => {
    const stored = (await prisma.user.findUnique({
      where: { username: "admin" },
    })) as { passwordHash: string };
    expect(stored.passwordHash).not.toBe("E&M!cVV%");
    expect(stored.passwordHash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("E&M!cVV%", stored.passwordHash)).toBe(true);
  });

  it("falla cerrado en producción sin JWT_SECRET", async () => {
    const token = createAuthToken("admin");
    const previousNodeEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.JWT_SECRET;
    try {
      const res = await loginPost({ username: "admin", password: "E&M!cVV%" });
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({
        error: "Autenticación no configurada",
      });
      expect(verifyAuthToken(token)).toBeNull();
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV =
        previousNodeEnv;
      process.env.JWT_SECRET = "route-test-secret";
    }
  });

  it("rechaza JSON inválido y campos faltantes con 400", async () => {
    const malformed = await loginPost("{esto no es json");
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: "JSON inválido" });

    for (const body of [
      {},
      { username: "admin" },
      { username: "", password: "x" },
      [],
    ]) {
      const res = await loginPost(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Usuario y contraseña requeridos",
      });
    }
  });
});

describe("GET /api/auth/me", () => {
  it("devuelve el usuario autenticado con un JWT válido", async () => {
    const res = await meGet({
      authorization: `Bearer ${createAuthToken("admin", undefined, adminId)}`,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toEqual({ username: "admin", role: "ADMIN" });
    expect(typeof body.expiresAt).toBe("string");
  });

  it("rechaza JWT con payload manipulado o firma alterada en la ruta", async () => {
    const token = createAuthToken("admin");
    const [header, payload, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({
        sub: "admin",
        username: "admin",
        role: "ADMIN",
        iss: "app-ferias",
        iat: 1,
        exp: 4_000_000_000,
      }),
    ).toString("base64url");
    const flipped =
      signature.slice(0, -1) + (signature.endsWith("A") ? "B" : "A");
    for (const tampered of [
      `${header}.${forged}.${signature}`,
      `${header}.${payload}.${flipped}`,
    ]) {
      const res = await meGet({ authorization: `Bearer ${tampered}` });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "No autorizado" });
    }
  });

  it("responde 401 sin token o con token inválido", async () => {
    const cases: Record<string, string>[] = [
      {},
      { authorization: "Bearer token-invalido" },
      { authorization: "Basic abc" },
      { authorization: `Bearer ${createAuthToken("admin")}x` },
    ];
    for (const headers of cases) {
      const res = await meGet(headers);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "No autorizado" });
    }
  });
});
