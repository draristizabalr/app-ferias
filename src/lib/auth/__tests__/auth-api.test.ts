import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { POST as login } from "@/app/api/auth/login/route";
import { GET as me } from "@/app/api/auth/me/route";
import { createAuthToken, verifyAuthToken } from "@/lib/auth/jwt";

const ORIGINAL_ENV = {
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  JWT_SECRET: process.env.JWT_SECRET,
};

beforeEach(() => {
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD;
  process.env.JWT_SECRET = "route-test-secret";
});

afterEach(() => {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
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
  it("emite un JWT válido con la cuenta ADMIN admin / E&M!cVV%", async () => {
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
      authorization: `Bearer ${createAuthToken("admin")}`,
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
