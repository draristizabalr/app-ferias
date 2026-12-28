import { describe, expect, it } from "bun:test";
import path from "node:path";
import { resolveDatasource } from "@/lib/datasource";

const LOCAL_DEFAULT = `file:${path.resolve(process.cwd(), "prisma", "dev.db")}`;

describe("resolveDatasource", () => {
  it("usa la base local por defecto cuando no hay entorno configurado", () => {
    expect(resolveDatasource({})).toEqual({ url: LOCAL_DEFAULT });
  });

  it("toma la URL de Turso y su auth token de las variables de entorno", () => {
    expect(
      resolveDatasource({
        DATABASE_URL: "libsql://feria-zulacop.turso.io",
        DATABASE_AUTH_TOKEN: "token-secreto",
      }),
    ).toEqual({
      url: "libsql://feria-zulacop.turso.io",
      authToken: "token-secreto",
    });
  });

  it("acepta el fallback TURSO_DATABASE_URL / TURSO_AUTH_TOKEN", () => {
    expect(
      resolveDatasource({
        TURSO_DATABASE_URL: "libsql://feria-zulacop.turso.io",
        TURSO_AUTH_TOKEN: "token-turso",
      }),
    ).toEqual({
      url: "libsql://feria-zulacop.turso.io",
      authToken: "token-turso",
    });
  });

  it("resuelve las URL file: relativas contra el directorio del schema", () => {
    expect(resolveDatasource({ DATABASE_URL: "file:./dev.db" })).toEqual({
      url: `file:${path.resolve(process.cwd(), "prisma", "dev.db")}`,
    });
  });

  it("deja intactas las URL file: absolutas", () => {
    const absolute = `file:${path.resolve("/tmp", "feria.db")}`;
    expect(resolveDatasource({ DATABASE_URL: absolute })).toEqual({
      url: absolute,
    });
  });

  it("trata valores vacíos o en blanco como no configurados", () => {
    expect(
      resolveDatasource({
        DATABASE_URL: "   ",
        DATABASE_AUTH_TOKEN: "",
        TURSO_DATABASE_URL: "",
      }),
    ).toEqual({ url: LOCAL_DEFAULT });
  });
});
