import { buildInitialCatalog, buildInitialDataset } from "./seed";
import type { Decreto, FeriaState } from "./types";

export const DEFAULT_DECRETO: Decreto = {
  estado: "espera",
  numero: "En trámite",
  fecha: "",
  nota:
    "Cubre horarios extendidos de Bulevares ILC (hasta 3:00 a.m.) y establecimientos durante la Feria 70°. No genera bloqueos por horario.",
};

export const createInitialState = (): FeriaState => {
  const catalog = buildInitialCatalog();
  return {
    catalog,
    masters: buildInitialDataset(catalog),
    decreto: { ...DEFAULT_DECRETO },
  };
};
