import { FERIA_DATES } from "./constants";
import type {
  CatalogReq,
  EstadoKey,
  Expediente,
  Meta,
  Metrics,
  ReqData,
  ResolvedReq,
} from "./types";

export const getDatesInRange = (
  startDate: string,
  endDate?: string,
): string[] => {
  if (!startDate) return [];
  const end = endDate || startDate;
  return FERIA_DATES.map((d) => d.date).filter(
    (d) => d >= startDate && d <= end,
  );
};

export const isReqInheritedByChild = (
  req: CatalogReq,
  parentType: string | null | undefined,
): boolean => {
  if (parentType === "marco_funciones") {
    return req.scope === "padre" || req.scope === "hibrido";
  }
  if (parentType === "itinerante") {
    return req.itinerantScope === "padre";
  }
  return false;
};

export const checkDateCoverage = (
  validFrom: string,
  validTo: string,
  targetStart?: string,
  targetEnd?: string,
): boolean => {
  if (!validFrom && !validTo) return true;
  const end = targetEnd || targetStart;
  if (validFrom && targetStart && targetStart < validFrom) return false;
  if (validTo && end && end > validTo) return false;
  return true;
};

export const resolveReqState = (
  ev: Expediente,
  req: CatalogReq,
  parentEv: Expediente | null = null,
): ResolvedReq => {
  const own: ReqData = ev.requisitos?.[req.id] || {
    estado: "na",
    nota: "",
    validFrom: "",
    validTo: "",
    enlaceDoc: "",
    override: false,
  };
  if (parentEv) {
    const inheritedByDefault = isReqInheritedByChild(req, parentEv.tipo);
    if (inheritedByDefault && !own.override) {
      const pData: ReqData = parentEv.requisitos?.[req.id] || {
        estado: "na",
        nota: "",
        validFrom: "",
        validTo: "",
        enlaceDoc: "",
      };
      const covered =
        pData.estado === "aprobado"
          ? checkDateCoverage(
              pData.validFrom,
              pData.validTo,
              ev.fecha,
              ev.fecha,
            )
          : true;
      return {
        ...pData,
        inherited: true,
        override: false,
        coverageAlert: !covered,
      };
    }
    return {
      ...own,
      inherited: false,
      override: Boolean(own.override && inheritedByDefault),
      coverageAlert: false,
    };
  }
  if (ev.tipo === "continuo") {
    const covered =
      own.estado === "aprobado"
        ? checkDateCoverage(
            own.validFrom,
            own.validTo,
            ev.startDate,
            ev.endDate,
          )
        : true;
    return {
      ...own,
      inherited: false,
      override: false,
      coverageAlert: !covered,
    };
  }
  const covered =
    ev.tipo === "marco_funciones" || ev.tipo === "itinerante"
      ? own.estado === "aprobado"
        ? checkDateCoverage(
            own.validFrom,
            own.validTo,
            ev.startDate,
            ev.endDate,
          )
        : true
      : true;
  return { ...own, inherited: false, override: false, coverageAlert: !covered };
};

export const computeMetrics = (
  ev: Expediente,
  catalog: CatalogReq[],
  parentEv: Expediente | null = null,
): Metrics => {
  if (ev.externalJurisdiction) {
    return {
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
    };
  }
  let aplicables = 0;
  let aprobados = 0;
  let enTramite = 0;
  let observaciones = 0;
  let pendientes = 0;
  let bloqueosCriticos = 0;
  let coverageAlerts = 0;
  catalog.forEach((req) => {
    if (!req.activo) return;
    if (
      !parentEv &&
      (ev.tipo === "marco_funciones" || ev.tipo === "itinerante")
    ) {
      if (!isReqInheritedByChild(req, ev.tipo)) return;
    }
    const res = resolveReqState(ev, req, parentEv);
    if (res.estado !== "na") {
      aplicables++;
      if (res.coverageAlert) {
        coverageAlerts++;
        bloqueosCriticos++;
      } else if (res.estado === "aprobado") {
        aprobados++;
      } else if (res.estado === "en_tramite") {
        enTramite++;
      } else if (res.estado === "observaciones") {
        observaciones++;
      } else {
        pendientes++;
      }
      if (
        req.critical &&
        (res.estado === "pendiente" || res.estado === "observaciones")
      ) {
        bloqueosCriticos++;
      }
    }
  });
  (ev.requisitosPersonalizados || []).forEach((creq) => {
    if (creq.estado !== "na") {
      aplicables++;
      if (creq.estado === "aprobado") aprobados++;
      else if (creq.estado === "en_tramite") enTramite++;
      else if (creq.estado === "observaciones") observaciones++;
      else pendientes++;
      if (
        creq.critical &&
        (creq.estado === "pendiente" || creq.estado === "observaciones")
      ) {
        bloqueosCriticos++;
      }
    }
  });
  const porcentaje =
    aplicables === 0 ? 100 : Math.round((aprobados / aplicables) * 100);
  const apto =
    aplicables > 0 &&
    aprobados === aplicables &&
    coverageAlerts === 0 &&
    bloqueosCriticos === 0;
  return {
    aplicables,
    aprobados,
    enTramite,
    observaciones,
    pendientes,
    bloqueosCriticos,
    coverageAlerts,
    porcentaje,
    apto,
    external: false,
  };
};

export const makeReqs = (
  perfilId: string,
  catalog: CatalogReq[],
  overrides: Record<string, Partial<ReqData>> = {},
  onlyParentScopeForType: string | null = null,
  onlyChildScopeForType: string | null = null,
): Record<string, ReqData> => {
  const reqs: Record<string, ReqData> = {};
  catalog.forEach((c) => {
    if (!c.activo) return;
    const aplicaPerfil = c.perfilesDefault.includes(perfilId);
    let estado: EstadoKey = aplicaPerfil ? "pendiente" : "na";
    if (
      onlyParentScopeForType &&
      !isReqInheritedByChild(c, onlyParentScopeForType)
    ) {
      estado = "na";
    }
    if (
      onlyChildScopeForType &&
      isReqInheritedByChild(c, onlyChildScopeForType)
    ) {
      estado = "na";
    }
    reqs[c.id] = {
      estado,
      nota: "",
      validFrom: "",
      validTo: "",
      enlaceDoc: "",
      override: false,
      ...(overrides[c.id] || {}),
    };
  });
  return reqs;
};

export const emptyMeta = (overrides: Partial<Meta> = {}): Meta => ({
  radicadoGed: "",
  oficioRespuesta: "",
  productor: "",
  repLegal: "",
  correo: "",
  aforo: "",
  polizaSmmlv: "",
  acceso: "Gratuito",
  fechaLimite: "",
  enlaceDrive: "",
  observaciones: "",
  ...overrides,
});
