import type {
  DecretoEstadoInfo,
  EstadoInfo,
  EstadoKey,
  ExpedienteTipo,
  ExpedienteTypeInfo,
  FeriaDate,
  PerfilInfo,
} from "./types";

export const FERIA_DATES: FeriaDate[] = [
  { date: "2027-01-02", label: "S\xE1b 2 Ene", short: "S\xE1b 2" },
  { date: "2027-01-03", label: "Dom 3 Ene", short: "Dom 3" },
  { date: "2027-01-04", label: "Lun 4 Ene", short: "Lun 4" },
  { date: "2027-01-05", label: "Mar 5 Ene", short: "Mar 5" },
  { date: "2027-01-06", label: "Mi\xE9 6 Ene", short: "Mi\xE9 6" },
  { date: "2027-01-07", label: "Jue 7 Ene", short: "Jue 7" },
  { date: "2027-01-08", label: "Vie 8 Ene", short: "Vie 8" },
  { date: "2027-01-09", label: "S\xE1b 9 Ene", short: "S\xE1b 9" },
  { date: "2027-01-10", label: "Dom 10 Ene", short: "Dom 10" }
];
export const EXPEDIENTE_TYPES: Record<ExpedienteTipo, ExpedienteTypeInfo> = {
  continuo: {
    id: "continuo",
    label: "Continuo Homog\xE9neo",
    short: "Tipo A \xB7 Continuo",
    badge: "bg-teal-50 text-teal-800 border-teal-200",
    desc: "1 expediente maestro que cubre varios d\xEDas con operaci\xF3n homog\xE9nea."
  },
  marco_funciones: {
    id: "marco_funciones",
    label: "Marco + Funciones Hijas",
    short: "Tipo B \xB7 Marco+Hijos",
    badge: "bg-indigo-50 text-indigo-800 border-indigo-200",
    desc: "Padre para recinto/operador + Hijos por noche/funci\xF3n (PULEP, repertorio, etc.)."
  },
  itinerante: {
    id: "itinerante",
    label: "Serie Itinerante Multi-sede",
    short: "Tipo C \xB7 Itinerante",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    desc: "Padre jur\xEDdico del organizador + Hijos territoriales por barrio/etapa."
  },
  unico: {
    id: "unico",
    label: "Evento \xDAnico Independiente",
    short: "Tipo D \xB7 \xDAnico",
    badge: "bg-slate-100 text-slate-800 border-slate-300",
    desc: "Expediente 100% independiente de una sola fecha."
  }
};
export const PERFILES_MAP: Record<string, PerfilInfo> = {
  espectaculo_masivo: {
    id: "espectaculo_masivo",
    label: "Espect\xE1culo P\xFAblico Masivo",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    reqs: ["R01", "R02", "R03", "R04", "R05", "R06", "R07", "R08", "R09", "R10", "R11", "R12", "R13", "R14", "R15", "R16", "R17", "R20"]
  },
  espectaculo_pirotecnia: {
    id: "espectaculo_pirotecnia",
    label: "Masivo + Pirotecnia / Drones",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
    reqs: ["R01", "R02", "R03", "R04", "R05", "R06", "R07", "R08", "R09", "R10", "R11", "R12", "R13", "R14", "R15", "R16", "R17", "R19", "R20"]
  },
  desfile_via: {
    id: "desfile_via",
    label: "Desfile / V\xEDa P\xFAblica",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    reqs: ["R04", "R05", "R06", "R07", "R09", "R11", "R12", "R13", "R14", "R15", "R16", "R20", "R21"]
  },
  taurino_equino: {
    id: "taurino_equino",
    label: "Taurino / Equino / Cabalgata",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    reqs: ["R01", "R02", "R03", "R04", "R05", "R06", "R07", "R08", "R09", "R10", "R11", "R12", "R13", "R14", "R15", "R16", "R17", "R18", "R20", "R21"]
  },
  feria_comercial: {
    id: "feria_comercial",
    label: "Feria Comercial / Bulevar / Artesanal",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
    reqs: ["R04", "R05", "R06", "R07", "R09", "R10", "R11", "R12", "R13", "R14", "R15", "R16", "R17", "R20", "R21"]
  },
  cultural_teatro: {
    id: "cultural_teatro",
    label: "Cultural / Teatro / Exposici\xF3n / Cine",
    badge: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200",
    reqs: ["R04", "R06", "R08", "R09", "R10", "R12", "R13", "R14", "R16", "R17"]
  },
  deportivo: {
    id: "deportivo",
    label: "Evento Deportivo",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    reqs: ["R04", "R05", "R06", "R07", "R09", "R10", "R11", "R12", "R13", "R14", "R16"]
  },
  reinado: {
    id: "reinado",
    label: "Agenda Reinado del Caf\xE9 55\xAA",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    reqs: ["R04", "R07", "R10", "R11", "R14", "R15", "R16"]
  }
};
export const PERFIL_KEYS = Object.keys(PERFILES_MAP);
export const ESTADOS: Record<EstadoKey, EstadoInfo> = {
  pendiente: {
    key: "pendiente",
    label: "Pendiente",
    short: "Pend.",
    activeBtn: "bg-rose-600 text-white border-rose-600",
    cellClass: "bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200",
    symbol: "\u25CB"
  },
  en_tramite: {
    key: "en_tramite",
    label: "En tr\xE1mite",
    short: "Tr\xE1mite",
    activeBtn: "bg-blue-600 text-white border-blue-600",
    cellClass: "bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200",
    symbol: "\u23F1"
  },
  observaciones: {
    key: "observaciones",
    label: "Con observaciones",
    short: "Obs.",
    activeBtn: "bg-amber-500 text-white border-amber-500",
    cellClass: "bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-300",
    symbol: "!"
  },
  aprobado: {
    key: "aprobado",
    label: "Aprobado",
    short: "Aprob.",
    activeBtn: "bg-emerald-600 text-white border-emerald-600",
    cellClass: "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border-emerald-300",
    symbol: "\u2713"
  },
  na: {
    key: "na",
    label: "No Aplica",
    short: "N/A",
    activeBtn: "bg-slate-600 text-white border-slate-600",
    cellClass: "bg-slate-50 text-slate-400 hover:bg-slate-100 border-slate-200 line-through",
    symbol: "\u2014"
  }
};
export const ESTADO_CYCLE: EstadoKey[] = ["pendiente", "en_tramite", "observaciones", "aprobado", "na"];
export const DECRETO_ESTADOS: DecretoEstadoInfo[] = [
  { key: "espera", label: "En espera de aprobaci\xF3n y firmas", color: "bg-amber-500/20 text-amber-200 border-amber-400/40" },
  { key: "firmado", label: "Firmado / En tr\xE1mite de publicaci\xF3n", color: "bg-blue-500/20 text-blue-200 border-blue-400/40" },
  { key: "publicado", label: "Publicado y Vigente", color: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40" }
];
