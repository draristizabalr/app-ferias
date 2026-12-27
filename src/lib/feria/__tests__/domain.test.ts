import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import {
  checkDateCoverage,
  computeMetrics,
  emptyMeta,
  getDatesInRange,
  isReqInheritedByChild,
  makeReqs,
  resolveReqState,
} from "@/lib/feria/logic";
import { buildInitialCatalog, buildInitialDataset } from "@/lib/feria/seed";
import type { CatalogReq, ChildExp, MasterExp } from "@/lib/feria/types";

const sha = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

const catalog = buildInitialCatalog();
const masters = buildInitialDataset(catalog);

const computed = masters.map((master) => {
  const metrics = computeMetrics(master, catalog, null);
  const hijos = (master.hijos || []).map((h) => ({
    ...h,
    metrics: computeMetrics(h, catalog, master),
  }));
  return { ...master, metrics, hijos };
});

function kpis(computedMasters: typeof computed) {
  let totalHijos = 0;
  let aptos = 0;
  let conBloqueantes = 0;
  let alertasVigencia = 0;
  let externos = 0;
  computedMasters.forEach((m) => {
    if (m.tipo === "continuo" || m.tipo === "unico") {
      if (m.metrics.apto) aptos++;
      if (m.metrics.bloqueosCriticos > 0) conBloqueantes++;
      alertasVigencia += m.metrics.coverageAlerts;
    } else {
      alertasVigencia += m.metrics.coverageAlerts;
      m.hijos.forEach((h) => {
        totalHijos++;
        if (h.externalJurisdiction) {
          externos++;
        } else {
          if (h.metrics.apto) aptos++;
          if (h.metrics.bloqueosCriticos > 0) conBloqueantes++;
          alertasVigencia += h.metrics.coverageAlerts;
        }
      });
    }
  });
  return { totalHijos, aptos, conBloqueantes, alertasVigencia, externos };
}

describe("equivalencia con la SPA legada (oráculo ejecutado sobre index.html)", () => {
  it("el catálogo semilla es idéntico al legado (21 requisitos R01..R21)", () => {
    expect(catalog).toHaveLength(21);
    expect(catalog.map((c) => c.id)).toEqual([
      "R01",
      "R02",
      "R03",
      "R04",
      "R05",
      "R06",
      "R07",
      "R08",
      "R09",
      "R10",
      "R11",
      "R12",
      "R13",
      "R14",
      "R15",
      "R16",
      "R17",
      "R18",
      "R19",
      "R20",
      "R21",
    ]);
    expect(sha(catalog)).toBe(
      "80095b5ece5ffd60c7f2f1a72835671d3e5b5d5111382f1a12500eda94daa3fc",
    );
  });

  it("el dataset semilla es idéntico al legado (84 maestros · 78 hijos · 31/7/5/41)", () => {
    expect(masters).toHaveLength(84);
    const tipoCounts: Record<string, number> = {};
    masters.forEach((m) => {
      tipoCounts[m.tipo] = (tipoCounts[m.tipo] || 0) + 1;
    });
    expect(tipoCounts).toEqual({
      continuo: 31,
      marco_funciones: 7,
      itinerante: 5,
      unico: 41,
    });
    expect(masters.reduce((acc, m) => acc + m.hijos.length, 0)).toBe(78);
    expect(masters[0]).toMatchObject({
      id: "M-001",
      nombre: "Bulevares Experiencia ILC",
      hijos: [],
    });
    expect(Object.keys(masters[0].requisitos)).toHaveLength(21);
    expect(sha(computed)).toBe(
      "b13708363f9a70a7c06ff9012cad62bd9554f827254185a70feee5038372a4fc",
    );
  });

  it("los KPIs agregados coinciden con el legado", () => {
    expect(kpis(computed)).toEqual({
      totalHijos: 78,
      aptos: 0,
      conBloqueantes: 145,
      alertasVigencia: 0,
      externos: 5,
    });
  });
});

describe("reglas de dominio", () => {
  const req = (patch: Partial<CatalogReq> = {}): CatalogReq => ({
    id: "R01",
    num: 1,
    shortName: "Req",
    name: "Requisito",
    entity: "Entidad",
    critical: false,
    scope: "padre",
    itinerantScope: "hijo",
    activo: true,
    perfilesDefault: ["p1"],
    ...patch,
  });

  it("getDatesInRange recorta las fechas de feria al rango pedido", () => {
    expect(getDatesInRange("2027-01-02", "2027-01-04")).toEqual([
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ]);
    expect(getDatesInRange("2027-01-05")).toEqual(["2027-01-05"]);
    expect(getDatesInRange("")).toEqual([]);
    expect(getDatesInRange("2027-02-01", "2027-02-10")).toEqual([]);
  });

  it("isReqInheritedByChild aplica la herencia padre–hijo según el tipo de maestro", () => {
    expect(
      isReqInheritedByChild(req({ scope: "padre" }), "marco_funciones"),
    ).toBe(true);
    expect(
      isReqInheritedByChild(req({ scope: "hibrido" }), "marco_funciones"),
    ).toBe(true);
    expect(
      isReqInheritedByChild(req({ scope: "hijo" }), "marco_funciones"),
    ).toBe(false);
    expect(
      isReqInheritedByChild(req({ itinerantScope: "padre" }), "itinerante"),
    ).toBe(true);
    expect(
      isReqInheritedByChild(req({ itinerantScope: "hijo" }), "itinerante"),
    ).toBe(false);
    expect(isReqInheritedByChild(req({ scope: "padre" }), "unico")).toBe(false);
    expect(isReqInheritedByChild(req({ scope: "padre" }), null)).toBe(false);
  });

  it("checkDateCoverage detecta documentos vencidos o que arrancan tarde", () => {
    expect(checkDateCoverage("", "", "2027-01-02", "2027-01-03")).toBe(true);
    expect(
      checkDateCoverage("2027-01-02", "2027-01-10", "2027-01-05", "2027-01-06"),
    ).toBe(true);
    expect(
      checkDateCoverage("2027-01-05", "2027-01-10", "2027-01-02", "2027-01-06"),
    ).toBe(false);
    expect(
      checkDateCoverage("2027-01-02", "2027-01-03", "2027-01-05", "2027-01-06"),
    ).toBe(false);
  });

  it("resolveReqState hereda del padre en hijos y respeta el override", () => {
    const parent = {
      id: "M-1",
      tipo: "marco_funciones",
      nombre: "P",
      escenario: "E",
      horario: "H",
      artistas: "",
      startDate: "2027-01-02",
      endDate: "2027-01-03",
      perfil: "p1",
      metadatos: emptyMeta(),
      requisitos: {
        R01: {
          estado: "aprobado",
          nota: "ok",
          validFrom: "2027-01-01",
          validTo: "2027-01-10",
          enlaceDoc: "",
        },
      },
      requisitosPersonalizados: [],
      hijos: [],
    } satisfies MasterExp;
    const child = {
      id: "H-1",
      parentId: "M-1",
      fecha: "2027-01-02",
      nombre: "C",
      escenario: "E",
      horario: "H",
      artistas: "",
      externalJurisdiction: false,
      pulepCode: "",
      metadatos: emptyMeta(),
      requisitos: {},
      requisitosPersonalizados: [],
    } satisfies ChildExp;
    const inherited = resolveReqState(child, req({ scope: "padre" }), parent);
    expect(inherited).toMatchObject({
      estado: "aprobado",
      inherited: true,
      override: false,
      coverageAlert: false,
    });

    const overridden = resolveReqState(
      {
        ...child,
        requisitos: {
          R01: {
            estado: "pendiente",
            nota: "",
            validFrom: "",
            validTo: "",
            enlaceDoc: "",
            override: true,
          },
        },
      },
      req({ scope: "padre" }),
      parent,
    );
    expect(overridden).toMatchObject({
      estado: "pendiente",
      inherited: false,
      override: true,
      coverageAlert: false,
    });

    const expired = resolveReqState(child, req({ scope: "padre" }), {
      ...parent,
      requisitos: {
        R01: {
          estado: "aprobado",
          nota: "",
          validFrom: "2027-01-01",
          validTo: "2027-01-01",
          enlaceDoc: "",
        },
      },
    });
    expect(expired.coverageAlert).toBe(true);
  });

  it("computeMetrics marca jurisdicción externa como apta y cuenta bloqueantes críticos", () => {
    expect(
      computeMetrics(
        {
          ...({} as ChildExp),
          requisitos: {},
          requisitosPersonalizados: [],
          externalJurisdiction: true,
        } as ChildExp,
        catalog,
      ),
    ).toEqual({
      aplicables: 0,
      aprobados: 0,
      enTramite: 0,
      observaciones: 0,
      pendientes: 0,
      bloqueosCriticos: 0,
      coverageAlerts: 0,
      porcentaje: 100,
      apto: true,
      external: true,
    });

    const ev: MasterExp = {
      id: "M-9",
      tipo: "unico",
      nombre: "E",
      escenario: "E",
      horario: "H",
      artistas: "",
      startDate: "2027-01-02",
      endDate: "2027-01-02",
      perfil: "p1",
      metadatos: emptyMeta(),
      requisitos: {},
      requisitosPersonalizados: [
        {
          id: "ADHOC-1",
          name: "Extra",
          critical: true,
          estado: "pendiente",
          nota: "",
        },
      ],
      hijos: [],
    };
    const m = computeMetrics(ev, [req({ id: "R01", critical: true })]);
    // R01 sin entrada en ev.requisitos resuelve "na" (no aplica); solo cuenta el adhoc crítico pendiente.
    expect(m).toMatchObject({
      aplicables: 1,
      aprobados: 0,
      pendientes: 1,
      bloqueosCriticos: 1,
      porcentaje: 0,
      apto: false,
      external: false,
    });
  });

  it("makeReqs aplica perfil por defecto y alcance de padre/hijo", () => {
    const cat = [
      req({ id: "R01", perfilesDefault: ["p1"], scope: "padre" }),
      req({ id: "R02", perfilesDefault: ["p2"], scope: "padre" }),
    ];
    expect(makeReqs("p1", cat, {}, "marco_funciones", null)).toEqual({
      R01: expect.objectContaining({ estado: "pendiente" }),
      R02: expect.objectContaining({ estado: "na" }),
    });
    expect(makeReqs("p1", cat, {}, null, "marco_funciones")).toEqual({
      R01: expect.objectContaining({ estado: "na" }),
      R02: expect.objectContaining({ estado: "na" }),
    });
  });

  it("emptyMeta parte de los valores por defecto y aplica overrides", () => {
    expect(emptyMeta()).toMatchObject({
      acceso: "Gratuito",
      radicadoGed: "",
      observaciones: "",
    });
    expect(emptyMeta({ acceso: "Pago", aforo: "500" })).toMatchObject({
      acceso: "Pago",
      aforo: "500",
      radicadoGed: "",
    });
  });
});
