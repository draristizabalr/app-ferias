import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USERNAME,
  seedAdminCredentials,
} from "@/lib/auth/credentials";
import { createAuthToken, verifyAuthToken } from "@/lib/auth/jwt";

const ENV_KEYS = ["ADMIN_USERNAME", "ADMIN_PASSWORD", "JWT_SECRET"] as const;
const originalEnv: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD;
  process.env.JWT_SECRET = "test-secret";
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("credenciales semilla del ADMIN", () => {
  it("usa la cuenta admin / E&M!cVV% pedida cuando no hay entorno", () => {
    expect(DEFAULT_ADMIN_USERNAME).toBe("admin");
    expect(DEFAULT_ADMIN_PASSWORD).toBe("E&M!cVV%");
    expect(seedAdminCredentials()).toEqual({
      username: "admin",
      password: "E&M!cVV%",
    });
  });

  it("permite configurar la cuenta semilla por entorno", () => {
    process.env.ADMIN_USERNAME = "supervisor";
    process.env.ADMIN_PASSWORD = "clave-larga";
    expect(seedAdminCredentials()).toEqual({
      username: "supervisor",
      password: "clave-larga",
    });
  });
});

describe("JWT", () => {
  it("firma y verifica un token con los claims de ADMIN", () => {
    const token = createAuthToken("admin", 1_700_000_000);
    expect(token.split(".")).toHaveLength(3);
    const payload = verifyAuthToken(token, 1_700_000_100);
    expect(payload).toMatchObject({
      sub: "admin",
      username: "admin",
      role: "ADMIN",
      iat: 1_700_000_000,
      exp: 1_700_000_000 + 60 * 60 * 8,
    });
  });

  it("incluye el id de usuario en uid cuando se emite desde la base", () => {
    const token = createAuthToken("admin", 1_700_000_000, "user-123");
    expect(verifyAuthToken(token, 1_700_000_100)).toMatchObject({
      sub: "admin",
      username: "admin",
      uid: "user-123",
    });
    const legacy = createAuthToken("admin", 1_700_000_000);
    expect(verifyAuthToken(legacy, 1_700_000_100)?.uid).toBeNull();
  });

  it("rechaza token manipulado, vencido, con otro secreto o malformado", () => {
    const token = createAuthToken("admin", 1_700_000_000);
    const [header] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({
        sub: "admin",
        username: "admin",
        role: "ADMIN",
        iss: "app-ferias",
        iat: 1_700_000_000,
        exp: 4_000_000_000,
      }),
    ).toString("base64url");
    expect(
      verifyAuthToken(`${header}.${forgedPayload}.sig`, 1_700_000_100),
    ).toBeNull();
    expect(verifyAuthToken(token, 1_700_000_000 + 60 * 60 * 8 + 1)).toBeNull();
    expect(verifyAuthToken("no-es-un-jwt", 1_700_000_100)).toBeNull();
    expect(verifyAuthToken("", 1_700_000_100)).toBeNull();

    process.env.JWT_SECRET = "otro-secreto";
    expect(verifyAuthToken(token, 1_700_000_100)).toBeNull();
  });

  it("rechaza un header con algoritmo distinto de HS256", () => {
    const fakeHeader = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" }),
    ).toString("base64url");
    const parts = createAuthToken("admin", 1_700_000_000).split(".");
    expect(
      verifyAuthToken(`${fakeHeader}.${parts[1]}.${parts[2]}`, 1_700_000_100),
    ).toBeNull();
  });
});
