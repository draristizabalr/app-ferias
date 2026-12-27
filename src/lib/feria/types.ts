export type Scope = "padre" | "hijo" | "hibrido";

export type EstadoKey =
  "pendiente" | "en_tramite" | "observaciones" | "aprobado" | "na";

export type ExpedienteTipo =
  "continuo" | "marco_funciones" | "itinerante" | "unico";

export interface FeriaDate {
  date: string;
  label: string;
  short: string;
}

export interface ExpedienteTypeInfo {
  id: ExpedienteTipo;
  label: string;
  short: string;
  badge: string;
  desc: string;
}

export interface PerfilInfo {
  id: string;
  label: string;
  badge: string;
  reqs: string[];
}

export interface EstadoInfo {
  key: EstadoKey;
  label: string;
  short: string;
  activeBtn: string;
  cellClass: string;
  symbol: string;
}

export interface DecretoEstadoInfo {
  key: string;
  label: string;
  color: string;
}

export interface CatalogReq {
  id: string;
  num?: number;
  shortName: string;
  name: string;
  entity: string;
  critical: boolean;
  scope: Scope;
  itinerantScope: Scope;
  activo: boolean;
  perfilesDefault: string[];
}

export interface ReqData {
  estado: EstadoKey;
  nota: string;
  validFrom: string;
  validTo: string;
  enlaceDoc: string;
  override?: boolean;
}

export interface ResolvedReq extends ReqData {
  inherited: boolean;
  override: boolean;
  coverageAlert: boolean;
}

export interface CustomReq {
  id: string;
  name: string;
  critical: boolean;
  estado: EstadoKey;
  nota: string;
}

export interface Meta {
  radicadoGed: string;
  oficioRespuesta: string;
  productor: string;
  repLegal: string;
  correo: string;
  aforo: string;
  polizaSmmlv: string;
  acceso: string;
  fechaLimite: string;
  enlaceDrive: string;
  observaciones: string;
}

export interface Metrics {
  aplicables: number;
  aprobados: number;
  enTramite: number;
  observaciones: number;
  pendientes: number;
  bloqueosCriticos: number;
  coverageAlerts: number;
  porcentaje: number;
  apto: boolean;
  external: boolean;
}

export interface ExpedienteBase {
  id: string;
  nombre: string;
  escenario: string;
  horario: string;
  artistas: string;
  metadatos: Meta;
  requisitos: Record<string, ReqData>;
  requisitosPersonalizados: CustomReq[];
  metrics?: Metrics;
  // Master-only fields (optional here so masters and children share one accessor type).
  tipo?: ExpedienteTipo;
  startDate?: string;
  endDate?: string;
  perfil?: string;
  hijos?: ChildExp[];
  // Child-only fields.
  parentId?: string;
  fecha?: string;
  externalJurisdiction?: boolean;
  pulepCode?: string;
}

export interface MasterExp extends ExpedienteBase {
  tipo: ExpedienteTipo;
  startDate: string;
  endDate: string;
  perfil: string;
  hijos: ChildExp[];
  metrics?: Metrics;
}

export interface ChildExp extends ExpedienteBase {
  parentId: string;
  fecha: string;
  externalJurisdiction: boolean;
  pulepCode: string;
  metrics?: Metrics;
}

export type Expediente = MasterExp | ChildExp;

export interface Decreto {
  estado: string;
  numero: string;
  fecha: string;
  nota: string;
}

export interface FeriaState {
  catalog: CatalogReq[];
  masters: MasterExp[];
  decreto: Decreto;
}
