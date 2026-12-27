import { z } from "zod";
import { DECRETO_ESTADOS, PERFIL_KEYS } from "@/lib/feria/constants";
import type { FeriaState } from "@/lib/feria/types";

const scopeSchema = z.enum(["padre", "hijo", "hibrido"]);
const estadoSchema = z.enum([
  "pendiente",
  "en_tramite",
  "observaciones",
  "aprobado",
  "na",
]);
const tipoSchema = z.enum([
  "continuo",
  "marco_funciones",
  "itinerante",
  "unico",
]);
const perfilSchema = z.enum(PERFIL_KEYS as [string, ...string[]]);
const decretoEstadoSchema = z.enum(
  DECRETO_ESTADOS.map((d) => d.key) as [string, ...string[]],
);

const metaSchema = z
  .object({
    radicadoGed: z.string().optional(),
    oficioRespuesta: z.string().optional(),
    productor: z.string().optional(),
    repLegal: z.string().optional(),
    correo: z.string().optional(),
    aforo: z.string().optional(),
    polizaSmmlv: z.string().optional(),
    acceso: z.string().optional(),
    fechaLimite: z.string().optional(),
    enlaceDrive: z.string().optional(),
    observaciones: z.string().optional(),
  })
  .passthrough();

const reqDataSchema = z
  .object({
    estado: estadoSchema,
    nota: z.string().default(""),
    validFrom: z.string().default(""),
    validTo: z.string().default(""),
    enlaceDoc: z.string().default(""),
    override: z.boolean().optional(),
  })
  .passthrough();

const customReqSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    critical: z.boolean(),
    estado: estadoSchema,
    nota: z.string().default(""),
  })
  .passthrough();

const catalogReqSchema = z
  .object({
    id: z.string().min(1),
    num: z.number().optional(),
    shortName: z.string(),
    name: z.string(),
    entity: z.string(),
    critical: z.boolean(),
    scope: scopeSchema,
    itinerantScope: scopeSchema,
    activo: z.boolean(),
    perfilesDefault: z.array(z.string()),
  })
  .passthrough();

const childSchema = z
  .object({
    id: z.string().min(1),
    parentId: z.string().min(1),
    fecha: z.string(),
    nombre: z.string(),
    escenario: z.string(),
    horario: z.string(),
    artistas: z.string().default(""),
    externalJurisdiction: z.boolean().default(false),
    pulepCode: z.string().default(""),
    metadatos: metaSchema,
    requisitos: z.record(z.string(), reqDataSchema),
    requisitosPersonalizados: z.array(customReqSchema),
  })
  .passthrough();

const masterSchema = z
  .object({
    id: z.string().min(1),
    tipo: tipoSchema,
    nombre: z.string().min(1),
    escenario: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    horario: z.string(),
    perfil: perfilSchema,
    artistas: z.string().default(""),
    metadatos: metaSchema,
    requisitos: z.record(z.string(), reqDataSchema),
    requisitosPersonalizados: z.array(customReqSchema),
    hijos: z.array(childSchema),
  })
  .passthrough()
  .superRefine((master, ctx) => {
    const childIds = new Set<string>();
    master.hijos.forEach((child, index) => {
      if (childIds.has(child.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["hijos", index, "id"],
          message: `Hijo duplicado: ${child.id}`,
        });
      }
      childIds.add(child.id);
      if (child.parentId !== master.id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["hijos", index, "parentId"],
          message: `parentId ${child.parentId} no coincide con el maestro ${master.id}`,
        });
      }
    });
  });

const decretoSchema = z
  .object({
    estado: decretoEstadoSchema,
    numero: z.string(),
    fecha: z.string(),
    nota: z.string(),
  })
  .passthrough();

export const feriaStateSchema = z
  .object({
    catalog: z.array(catalogReqSchema).min(1),
    masters: z.array(masterSchema),
    decreto: decretoSchema,
  })
  .superRefine((state, ctx) => {
    const catalogIds = new Set<string>();
    state.catalog.forEach((req, index) => {
      if (catalogIds.has(req.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["catalog", index, "id"],
          message: `Requisito duplicado: ${req.id}`,
        });
      }
      catalogIds.add(req.id);
    });
    const masterIds = new Set<string>();
    state.masters.forEach((master, index) => {
      if (masterIds.has(master.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["masters", index, "id"],
          message: `Maestro duplicado: ${master.id}`,
        });
      }
      masterIds.add(master.id);
    });
  });

export type ParseResult =
  { ok: true; state: FeriaState } | { ok: false; issues: string[] };

export function parseFeriaState(payload: unknown): ParseResult {
  const parsed = feriaStateSchema.safeParse(payload);
  if (parsed.success) {
    return { ok: true, state: parsed.data as unknown as FeriaState };
  }
  return {
    ok: false,
    issues: parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "(raíz)"}: ${issue.message}`,
    ),
  };
}
