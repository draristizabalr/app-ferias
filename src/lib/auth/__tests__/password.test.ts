import { describe, expect, it } from "bun:test";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

describe("hash scrypt de contraseñas", () => {
  it("genera un hash con sal aleatoria que no expone la contraseña", async () => {
    const first = await hashPassword("E&M!cVV%");
    const second = await hashPassword("E&M!cVV%");
    expect(first).not.toBe("E&M!cVV%");
    expect(first).not.toContain("E&M!cVV%");
    expect(first).not.toBe(second);
    expect(first.startsWith("scrypt$")).toBe(true);
    expect(first.split("$")).toHaveLength(6);
  });

  it("verifica la contraseña correcta y rechaza cualquier otra", async () => {
    const hash = await hashPassword("E&M!cVV%");
    expect(await verifyPassword("E&M!cVV%", hash)).toBe(true);
    expect(await verifyPassword("e&m!cvv%", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("rechaza hashes almacenados malformados o con parámetros inválidos", async () => {
    for (const stored of [
      "",
      "texto-plano",
      "scrypt$16384$8$1$solo-sal",
      "scrypt$0$8$1$c2FsdA==$aGFzaA==",
      "scrypt$abc$8$1$c2FsdA==$aGFzaA==",
      "bcrypt$16384$8$1$c2FsdA==$aGFzaA==",
      "scrypt$16384$8$1$!!!$aGFzaA==",
    ]) {
      expect(await verifyPassword("E&M!cVV%", stored)).toBe(false);
    }
  });
});
