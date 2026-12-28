import { describe, expect, it } from "bun:test";
import { createInitialState } from "@/lib/feria/defaults";
import { summarizeStateChange } from "@/lib/state/changes";

describe("resumen de cambios de estado", () => {
  it("cuenta altas, cambios y bajas en catálogo, maestros, hijos y decreto", () => {
    const base = createInitialState();
    const master = base.masters.find((m) => m.hijos.length >= 2)!;
    expect(master).toBeDefined();
    const otherMaster = base.masters.find((m) => m.id !== master.id)!;
    const removedCatalog = base.catalog[0]!;
    const changedCatalog = base.catalog[1]!;

    const next = {
      catalog: [
        { ...changedCatalog, name: "Requisito renombrado" },
        ...base.catalog.slice(2),
        {
          ...removedCatalog,
          id: "REQ-NUEVO",
          shortName: "Nuevo",
          name: "Requisito nuevo",
        },
      ],
      masters: [
        {
          ...master,
          nombre: "Maestro renombrado",
          hijos: [
            { ...master.hijos[0]!, nombre: "Hijo renombrado" },
            ...master.hijos.slice(2),
            {
              ...master.hijos[0]!,
              id: "C-NUEVO",
              nombre: "Hijo nuevo",
            },
          ],
        },
        ...base.masters.filter(
          (m) => m.id !== master.id && m.id !== otherMaster.id,
        ),
        { ...otherMaster, id: "M-NUEVO", nombre: "Maestro nuevo", hijos: [] },
      ],
      decreto: { ...base.decreto, estado: "firmado" },
    };

    const summary = summarizeStateChange(base, next);
    expect(summary.catalog).toEqual({ added: 1, changed: 1, removed: 1 });
    expect(summary.masters).toEqual({
      added: 1,
      changed: 1,
      removed: 1,
      childrenAdded: 1,
      childrenChanged: 1,
      childrenRemoved: 1,
    });
    expect(summary.decretoChanged).toBe(true);
  });

  it("no reporta cambios cuando el estado es idéntico", () => {
    const base = createInitialState();
    const summary = summarizeStateChange(base, structuredClone(base));
    expect(summary).toEqual({
      catalog: { added: 0, changed: 0, removed: 0 },
      masters: {
        added: 0,
        changed: 0,
        removed: 0,
        childrenAdded: 0,
        childrenChanged: 0,
        childrenRemoved: 0,
      },
      decretoChanged: false,
    });
  });

  it("cuenta todo como alta cuando no hay estado previo", () => {
    const base = createInitialState();
    const summary = summarizeStateChange(null, base);
    const totalChildren = base.masters.reduce(
      (sum, m) => sum + m.hijos.length,
      0,
    );
    expect(summary.catalog).toEqual({
      added: base.catalog.length,
      changed: 0,
      removed: 0,
    });
    expect(summary.masters.added).toBe(base.masters.length);
    expect(summary.masters.childrenAdded).toBe(totalChildren);
    expect(summary.masters.changed).toBe(0);
    expect(summary.masters.removed).toBe(0);
    expect(summary.decretoChanged).toBe(true);
  });
});
