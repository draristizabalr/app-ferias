import { describe, expect, it } from "bun:test";
import { matchesAdminSearch } from "@/lib/feria/search";

const master = {
  nombre: "Bulevares Experiencia ILC",
  escenario: "Plaza de Bolívar",
  metadatos: {
    radicadoGed: "I-TRA-SINT-2026-00042",
  },
} as unknown as Parameters<typeof matchesAdminSearch>[0];

describe("búsqueda admin (tabla y KPIs)", () => {
  it("una consulta vacía o solo espacios incluye todos los expedientes", () => {
    expect(matchesAdminSearch(master, "")).toBe(true);
    expect(matchesAdminSearch(master, "   ")).toBe(true);
  });

  it("coincide por nombre sin distinguir mayúsculas", () => {
    expect(matchesAdminSearch(master, "bulevares")).toBe(true);
    expect(matchesAdminSearch(master, "ILC")).toBe(true);
    expect(matchesAdminSearch(master, "inexistente")).toBe(false);
  });

  it("coincide por escenario y por radicado GED", () => {
    expect(matchesAdminSearch(master, "plaza de bolívar")).toBe(true);
    expect(matchesAdminSearch(master, "PLAZA DE BOL")).toBe(true);
    expect(matchesAdminSearch(master, "i-tra-sint-2026-00042")).toBe(true);
  });

  it("recorta espacios alrededor de la consulta", () => {
    expect(matchesAdminSearch(master, "  bulevares  ")).toBe(true);
    expect(matchesAdminSearch(master, " bulevares ")).toBe(true);
  });

  it("tolera metadatos ausentes", () => {
    const sinMeta = { ...master, metadatos: undefined };
    expect(matchesAdminSearch(sinMeta, "bulevares")).toBe(true);
    expect(matchesAdminSearch(sinMeta, "I-TRA")).toBe(false);
  });
});
