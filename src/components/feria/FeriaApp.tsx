"use client";

import React from "react";
import type { ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CalendarRange,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  Copy,
  Download,
  FileText,
  FolderTree,
  GitBranch,
  Globe,
  Grid3x3,
  Link2,
  LogOut,
  MapPin,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ScrollText,
  Search,
  Settings,
  SlidersVertical,
  Trash2,
  TriangleAlert,
  Unlink,
  Upload,
  X,
} from "lucide-react";
import { clearStoredToken, getStoredToken } from "@/lib/auth/session";
import { StateSaver, type SavePayload } from "@/lib/state/state-saver";
import { useDialogA11y } from "@/components/ui/useDialogA11y";
import {
  DECRETO_ESTADOS,
  ESTADOS,
  ESTADO_CYCLE,
  EXPEDIENTE_TYPES,
  FERIA_DATES,
  PERFILES_MAP,
  PERFIL_KEYS,
} from "@/lib/feria/constants";
import {
  computeMetrics,
  emptyMeta,
  getDatesInRange,
  isReqInheritedByChild,
  makeReqs,
  resolveReqState,
} from "@/lib/feria/logic";
import { matchesAdminSearch } from "@/lib/feria/search";
import { buildInitialCatalog, buildInitialDataset } from "@/lib/feria/seed";
import type {
  CatalogReq,
  ChildExp,
  CustomReq,
  Decreto,
  FeriaState,
  MasterExp,
  ReqData,
  Metrics,
  Meta,
  ExpedienteTipo,
  ExpedienteBase,
  Scope,
} from "@/lib/feria/types";

type UpdateTarget = ExpedienteBase;

type ComputedChild = ChildExp & { metrics: Metrics };
type ComputedMaster = Omit<MasterExp, "hijos" | "metrics"> & {
  metrics: Metrics;
  hijos: ComputedChild[];
};

interface AgendaItem {
  key: string;
  masterId: string;
  childId: string | null;
  tipo: ExpedienteTipo;
  badgeText: string;
  nombre: string;
  escenario: string;
  horario: string;
  perfil: string;
  artistas: string;
  metrics: Metrics;
  externalJurisdiction: boolean;
  parentName: string | null;
  parentMetrics?: Metrics;
  metadatos: Meta;
}

interface MatrixRow {
  key: string;
  master: ComputedMaster;
  child: ComputedChild | null;
  label: string;
  sublabel: string;
  metrics: Metrics;
}

interface CrudModalState {
  mode: "create";
  data: {
    tipo: ExpedienteTipo;
    nombre: string;
    escenario: string;
    startDate: string;
    endDate: string;
    horario: string;
    perfil: string;
  };
}

const MAIN_TABS = [
  {
    id: "agenda",
    label: "Agenda D\xEDa a D\xEDa",
    short: "Agenda",
    icon: Calendar,
  },
  {
    id: "maestros",
    label: "Expedientes Maestros (Padre\u2013Hijo)",
    short: "Maestros",
    icon: FolderTree,
  },
  { id: "matriz", label: "Matriz Heatmap", short: "Matriz", icon: Grid3x3 },
  {
    id: "oficios",
    label: "Generador de Oficios",
    short: "Oficios",
    icon: FileText,
  },
  {
    id: "admin",
    label: "Administraci\xF3n Global",
    short: "Admin",
    icon: Settings,
  },
];
const MAIN_TAB_OPTIONS = MAIN_TABS.map((t) => ({
  value: t.id,
  elementId: `tab-${t.id}`,
}));
const ADMIN_TAB_OPTIONS = [
  { value: "eventos", elementId: "admin-tab-eventos" },
  { value: "catalogo", elementId: "admin-tab-catalogo" },
];
const SEMAFORO_LABELS: Record<string, string> = {
  bloqueado: "Con Bloqueantes Cr\xEDticos",
  vigencia: "Con Alerta de Vigencia",
  apto: "Aptos para Permiso (100%)",
};

function sameSavePayload(a: SavePayload, b: SavePayload): boolean {
  return (
    a.catalog === b.catalog &&
    a.masters === b.masters &&
    a.decreto === b.decreto
  );
}

function computeKpis(list: ComputedMaster[]) {
  const totalMaestros = list.length;
  let totalHijos = 0;
  let aptos = 0;
  let conBloqueantes = 0;
  let alertasVigencia = 0;
  let externos = 0;
  list.forEach((m) => {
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
  return {
    totalMaestros,
    totalHijos,
    aptos,
    conBloqueantes,
    alertasVigencia,
    externos,
  };
}

function renderEmptyState(message: string, hint: string) {
  return React.createElement(
    "div",
    {
      role: "status",
      className:
        "rounded-surface border border-slate-200 bg-white p-6 text-center",
    },
    React.createElement(
      "p",
      { className: "text-sm font-semibold text-slate-700" },
      message,
    ),
    React.createElement(
      "p",
      { className: "mt-1 text-xs text-slate-600" },
      hint,
    ),
  );
}

export default function FeriaApp({
  initialState,
  initialRevision,
}: {
  initialState: FeriaState;
  initialRevision: string;
}) {
  const [catalog, setCatalog] = React.useState<CatalogReq[]>(
    () => initialState.catalog,
  );
  const [masters, setMasters] = React.useState<MasterExp[]>(
    () => initialState.masters,
  );
  const [decreto, setDecreto] = React.useState<Decreto>(
    () => initialState.decreto,
  );
  const router = useRouter();

  const [activeTab, setActiveTab] = React.useState("agenda");
  const [saveStatus, setSaveStatus] = React.useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [isDirty, setIsDirty] = React.useState(false);
  const [selectedDate, setSelectedDate] = React.useState("2027-01-09");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterTipo, setFilterTipo] = React.useState("ALL");
  const [filterPerfil, setFilterPerfil] = React.useState("ALL");
  const [filterSemaforo, setFilterSemaforo] = React.useState("ALL");
  const [hideExternal, setHideExternal] = React.useState(false);
  const [expandedParents, setExpandedParents] = React.useState<
    Record<string, boolean>
  >({ "M-032": true, "M-033": true });
  const [matrixPage, setMatrixPage] = React.useState(1);
  const MATRIX_PAGE_SIZE = 20;
  const [drawerTarget, setDrawerTarget] = React.useState<{
    masterId: string;
    childId: string | null;
  } | null>(null);
  const [reqFilterMode, setReqFilterMode] = React.useState("todos");
  const [expandedReqId, setExpandedReqId] = React.useState<string | null>(null);
  const [newAdhocText, setNewAdhocText] = React.useState("");
  const [newAdhocCrit, setNewAdhocCrit] = React.useState(false);
  const [decretoModalOpen, setDecretoModalOpen] = React.useState(false);
  const [oficioTargetId, setOficioTargetId] = React.useState("M-052");
  const [adminSubTab, setAdminSubTab] = React.useState("eventos");
  const [adminSearch, setAdminSearch] = React.useState("");
  const [crudModal, setCrudModal] = React.useState<CrudModalState | null>(null);
  const [deleteConfirm, setDeleteConfirm] = React.useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [dataMenuOpen, setDataMenuOpen] = React.useState(false);
  const [newReqForm, setNewReqForm] = React.useState<{
    name: string;
    shortName: string;
    entity: string;
    critical: boolean;
    scope: Scope;
    itinerantScope: Scope;
  }>({
    name: "",
    shortName: "",
    entity: "",
    critical: false,
    scope: "padre",
    itinerantScope: "hijo",
  });
  const [toast, setToast] = React.useState<{
    msg: string;
    type: string;
  } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const dataMenuButtonRef = React.useRef<HTMLButtonElement>(null);
  const dataMenuRef = React.useRef<HTMLDivElement>(null);
  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };
  const payloadRef = React.useRef<SavePayload>({ catalog, masters, decreto });
  const savedPayloadRef = React.useRef<SavePayload>({
    catalog,
    masters,
    decreto,
  });
  const suppressSaveRef = React.useRef(false);
  const savingRef = React.useRef(false);
  const saveContextQueueRef = React.useRef<Array<"drawer" | "other">>([]);
  const drawerSnapshotRef = React.useRef<SavePayload | null>(null);
  const decretoSnapshotRef = React.useRef<SavePayload["decreto"] | null>(null);
  const saverRef = React.useRef<StateSaver | null>(null);
  if (saverRef.current === null) {
    saverRef.current = new StateSaver({
      initialRevision,
      getToken: () => getStoredToken(),
      getPayload: () => payloadRef.current,
      onEvent: (event) => {
        if (event.type === "saving") {
          savingRef.current = true;
          setSaveStatus("saving");
          return;
        }
        if (event.type === "saved") {
          savingRef.current = false;
          const saved = event.payload;
          savedPayloadRef.current = saved;
          const saveContext = saveContextQueueRef.current.shift();
          if (saveContext === "drawer" && drawerSnapshotRef.current !== null) {
            drawerSnapshotRef.current = saved;
          }
          if (decretoSnapshotRef.current !== null) {
            decretoSnapshotRef.current = saved.decreto;
          }
          setIsDirty(!sameSavePayload(payloadRef.current, saved));
          setSaveStatus("saved");
          return;
        }
        if (event.type === "unauthorized") {
          savingRef.current = false;
          saveContextQueueRef.current = [];
          clearStoredToken();
          router.replace("/login");
          setSaveStatus("idle");
          return;
        }
        if (event.type === "error") {
          savingRef.current = false;
          saveContextQueueRef.current.shift();
          setSaveStatus("error");
          setIsDirty(
            !sameSavePayload(payloadRef.current, savedPayloadRef.current),
          );
          showToast(event.message, "error");
          return;
        }
        savingRef.current = false;
        saveContextQueueRef.current = [];
        suppressSaveRef.current = true;
        const serverPayload = event.state;
        payloadRef.current = serverPayload;
        savedPayloadRef.current = serverPayload;
        if (drawerSnapshotRef.current !== null) {
          drawerSnapshotRef.current = serverPayload;
        }
        if (decretoSnapshotRef.current !== null) {
          decretoSnapshotRef.current = serverPayload.decreto;
        }
        setCatalog(event.state.catalog);
        setMasters(event.state.masters);
        setDecreto(event.state.decreto);
        setIsDirty(false);
        setSaveStatus("saved");
        showToast(
          "Otro cliente guardó cambios. Se recargó el estado.",
          "error",
        );
      },
    });
  }
  const submitSave = (explicitPayload?: SavePayload) => {
    payloadRef.current = explicitPayload ?? { catalog, masters, decreto };
    saveContextQueueRef.current.push(
      drawerSnapshotRef.current !== null ? "drawer" : "other",
    );
    saverRef.current?.requestSave();
  };
  const isFirstRender = React.useRef(true);
  React.useEffect(() => {
    payloadRef.current = { catalog, masters, decreto };
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (suppressSaveRef.current) {
      suppressSaveRef.current = false;
      return;
    }
    setIsDirty(!sameSavePayload(payloadRef.current, savedPayloadRef.current));
  }, [catalog, masters, decreto]);
  const activeCatalog = React.useMemo(
    () => catalog.filter((c) => c.activo),
    [catalog],
  );
  const mastersComputed = React.useMemo(() => {
    return masters.map((m) => {
      const mMetrics = computeMetrics(m, catalog, null);
      const hijosComputed = (m.hijos || []).map((h) => ({
        ...{ ...{}, ...h },
        ...{
          metrics: computeMetrics(h, catalog, m),
        },
      }));
      return {
        ...{ ...{}, ...m },
        ...{ metrics: mMetrics, hijos: hijosComputed },
      };
    });
  }, [masters, catalog]);
  const adminFilteredMasters = React.useMemo(
    () => mastersComputed.filter((m) => matchesAdminSearch(m, adminSearch)),
    [mastersComputed, adminSearch],
  );
  const getAgendaItemsForDate = React.useCallback(
    (dateStr: string): AgendaItem[] => {
      const items: AgendaItem[] = [];
      mastersComputed.forEach((m) => {
        if (m.tipo === "continuo") {
          const range = getDatesInRange(m.startDate, m.endDate);
          const idx = range.indexOf(dateStr);
          if (idx !== -1) {
            items.push({
              key: `${m.id}-${dateStr}`,
              masterId: m.id,
              childId: null,
              tipo: "continuo",
              badgeText: `Continuo \xB7 D\xEDa ${idx + 1}/${range.length}`,
              nombre: m.nombre,
              escenario: m.escenario,
              horario: m.horario,
              perfil: m.perfil,
              artistas: m.artistas,
              metrics: m.metrics,
              externalJurisdiction: false,
              parentName: null,
              metadatos: m.metadatos,
            });
          }
        } else if (m.tipo === "unico") {
          if (m.startDate === dateStr) {
            items.push({
              key: m.id,
              masterId: m.id,
              childId: null,
              tipo: "unico",
              badgeText: "Evento \xDAnico",
              nombre: m.nombre,
              escenario: m.escenario,
              horario: m.horario,
              perfil: m.perfil,
              artistas: m.artistas,
              metrics: m.metrics,
              externalJurisdiction: false,
              parentName: null,
              metadatos: m.metadatos,
            });
          }
        } else {
          m.hijos
            .filter((h) => h.fecha === dateStr)
            .forEach((h) => {
              items.push({
                key: h.id,
                masterId: m.id,
                childId: h.id,
                tipo: m.tipo,
                badgeText: `Funci\xF3n Hija \xB7 ${m.tipo === "marco_funciones" ? "Marco" : "Itinerante"}`,
                nombre: h.nombre,
                escenario: h.escenario,
                horario: h.horario,
                perfil: m.perfil,
                artistas: h.artistas,
                metrics: h.metrics,
                externalJurisdiction: h.externalJurisdiction,
                parentName: m.nombre,
                parentMetrics: m.metrics,
                metadatos: { ...{ ...{}, ...m.metadatos }, ...h.metadatos },
              });
            });
        }
      });
      return items;
    },
    [mastersComputed],
  );
  const dateSummaries = React.useMemo(() => {
    const map: Record<string, { count: number; blocked: number }> = {};
    FERIA_DATES.forEach((d) => {
      const items = getAgendaItemsForDate(d.date);
      map[d.date] = {
        count: items.length,
        blocked: items.filter(
          (i) => !i.externalJurisdiction && i.metrics.bloqueosCriticos > 0,
        ).length,
      };
    });
    return map;
  }, [getAgendaItemsForDate]);
  const agendaFilteredItems = React.useMemo(() => {
    const raw = getAgendaItemsForDate(selectedDate);
    const q = searchQuery.trim().toLowerCase();
    return raw.filter((item) => {
      let _a, _b;
      if (hideExternal && item.externalJurisdiction) return false;
      if (filterTipo !== "ALL" && item.tipo !== filterTipo) return false;
      if (filterPerfil !== "ALL" && item.perfil !== filterPerfil) return false;
      if (filterSemaforo === "apto" && !item.metrics.apto) return false;
      if (
        filterSemaforo === "bloqueado" &&
        (item.externalJurisdiction || item.metrics.bloqueosCriticos === 0)
      )
        return false;
      if (filterSemaforo === "vigencia" && item.metrics.coverageAlerts === 0)
        return false;
      if (q) {
        const hay =
          `${item.nombre} ${item.escenario} ${item.artistas} ${item.parentName || ""} ${((_a = item.metadatos) == null ? void 0 : _a.radicadoGed) || ""} ${((_b = item.metadatos) == null ? void 0 : _b.productor) || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    selectedDate,
    hideExternal,
    filterTipo,
    filterPerfil,
    filterSemaforo,
    searchQuery,
    getAgendaItemsForDate,
  ]);
  const matrixRows = React.useMemo(() => {
    const rows: MatrixRow[] = [];
    const q = searchQuery.trim().toLowerCase();
    mastersComputed.forEach((m) => {
      if (filterTipo !== "ALL" && m.tipo !== filterTipo) return;
      if (filterPerfil !== "ALL" && m.perfil !== filterPerfil) return;
      if (m.tipo === "continuo" || m.tipo === "unico") {
        const hay =
          `${m.nombre} ${m.escenario} ${m.metadatos.radicadoGed}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        rows.push({
          key: m.id,
          master: m,
          child: null,
          label: m.nombre,
          sublabel:
            m.tipo === "continuo"
              ? `${m.startDate} a ${m.endDate} \xB7 ${m.escenario}`
              : `${m.startDate} \xB7 ${m.escenario}`,
          metrics: m.metrics,
        });
      } else {
        m.hijos.forEach((h) => {
          if (hideExternal && h.externalJurisdiction) return;
          const hay = `${m.nombre} ${h.nombre} ${h.escenario}`.toLowerCase();
          if (q && !hay.includes(q)) return;
          rows.push({
            key: h.id,
            master: m,
            child: h,
            label: h.nombre,
            sublabel: `${h.fecha} \xB7 Padre: ${m.nombre}`,
            metrics: h.metrics,
          });
        });
      }
    });
    return rows;
  }, [mastersComputed, filterTipo, filterPerfil, hideExternal, searchQuery]);
  const maestrosFiltered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mastersComputed.filter((m) => {
      if (filterTipo !== "ALL" && m.tipo !== filterTipo) return false;
      if (!q) return true;
      const hay =
        `${m.nombre} ${m.escenario} ${m.hijos.map((h) => h.nombre).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [mastersComputed, filterTipo, searchQuery]);
  const scopedMasters = React.useMemo(() => {
    if (activeTab === "agenda") {
      const ids = new Set(agendaFilteredItems.map((item) => item.masterId));
      return mastersComputed.filter((m) => ids.has(m.id));
    }
    if (activeTab === "maestros") {
      return maestrosFiltered;
    }
    if (activeTab === "matriz") {
      const ids = new Set(matrixRows.map((row) => row.master.id));
      return mastersComputed.filter((m) => ids.has(m.id));
    }
    if (activeTab === "oficios") {
      const target = mastersComputed.find((m) => m.id === oficioTargetId);
      return target ? [target] : mastersComputed;
    }
    if (activeTab === "admin") {
      return adminFilteredMasters;
    }
    return mastersComputed;
  }, [
    activeTab,
    agendaFilteredItems,
    maestrosFiltered,
    matrixRows,
    oficioTargetId,
    adminFilteredMasters,
    mastersComputed,
  ]);
  const kpis = React.useMemo(() => computeKpis(scopedMasters), [scopedMasters]);
  const scopedTipoBreakdown = React.useMemo(() => {
    const counts: Record<ExpedienteTipo, number> = {
      continuo: 0,
      marco_funciones: 0,
      itinerante: 0,
      unico: 0,
    };
    scopedMasters.forEach((m) => {
      counts[m.tipo]++;
    });
    return `${counts.continuo} Cont \xB7 ${counts.marco_funciones} Marco \xB7 ${counts.itinerante} Itin \xB7 ${counts.unico} \xDAnic`;
  }, [scopedMasters]);
  const contextCaption = React.useMemo(() => {
    const tabLabel =
      MAIN_TABS.find((t) => t.id === activeTab)?.label || "Dashboard";
    const parts: string[] = [];
    if (activeTab === "agenda") {
      const dateLabel =
        FERIA_DATES.find((d) => d.date === selectedDate)?.label || selectedDate;
      parts.push(`Contexto: ${tabLabel}`, dateLabel);
      if (searchQuery.trim()) parts.push(`B\xFAsqueda: ${searchQuery.trim()}`);
      if (filterTipo !== "ALL")
        parts.push(
          `Tipo: ${EXPEDIENTE_TYPES[filterTipo as ExpedienteTipo]?.label || filterTipo}`,
        );
      if (filterPerfil !== "ALL")
        parts.push(
          `Perfil: ${PERFILES_MAP[filterPerfil]?.label || filterPerfil}`,
        );
      if (filterSemaforo !== "ALL")
        parts.push(
          `Sem\xE1foro: ${SEMAFORO_LABELS[filterSemaforo] || filterSemaforo}`,
        );
      if (hideExternal) parts.push("Ocultar jurisdicci\xF3n externa");
      return parts.join(" \xB7 ");
    }
    if (activeTab === "maestros") {
      if (!searchQuery.trim() && filterTipo === "ALL")
        return "Contexto: Todos los expedientes";
      parts.push(`Contexto: ${tabLabel}`);
      if (searchQuery.trim()) parts.push(`B\xFAsqueda: ${searchQuery.trim()}`);
      if (filterTipo !== "ALL")
        parts.push(
          `Tipo: ${EXPEDIENTE_TYPES[filterTipo as ExpedienteTipo]?.label || filterTipo}`,
        );
      return parts.join(" \xB7 ");
    }
    if (activeTab === "matriz") {
      if (
        !searchQuery.trim() &&
        filterTipo === "ALL" &&
        filterPerfil === "ALL" &&
        !hideExternal
      )
        return "Contexto: Todos los expedientes";
      parts.push(`Contexto: ${tabLabel}`);
      if (searchQuery.trim()) parts.push(`B\xFAsqueda: ${searchQuery.trim()}`);
      if (filterTipo !== "ALL")
        parts.push(
          `Tipo: ${EXPEDIENTE_TYPES[filterTipo as ExpedienteTipo]?.label || filterTipo}`,
        );
      if (filterPerfil !== "ALL")
        parts.push(
          `Perfil: ${PERFILES_MAP[filterPerfil]?.label || filterPerfil}`,
        );
      if (hideExternal) parts.push("Ocultar jurisdicci\xF3n externa");
      return parts.join(" \xB7 ");
    }
    if (activeTab === "oficios") {
      const target = mastersComputed.find((m) => m.id === oficioTargetId);
      if (!target) return "Contexto: Todos los expedientes";
      return `Contexto: ${tabLabel} \xB7 ${target.nombre}`;
    }
    if (activeTab === "admin") {
      const q = adminSearch.trim();
      if (!q) return "Contexto: Todos los expedientes";
      return `Contexto: ${tabLabel} \xB7 B\xFAsqueda: ${q}`;
    }
    return "Contexto: Todos los expedientes";
  }, [
    activeTab,
    selectedDate,
    searchQuery,
    filterTipo,
    filterPerfil,
    filterSemaforo,
    hideExternal,
    oficioTargetId,
    adminSearch,
    mastersComputed,
  ]);
  React.useEffect(
    () => setMatrixPage(1),
    [filterTipo, filterPerfil, hideExternal, searchQuery],
  );
  const updateMasterOrChild = (
    masterId: string,
    childId: string | null,
    updater: (target: UpdateTarget) => UpdateTarget,
  ) => {
    setMasters((prev) =>
      prev.map((m) => {
        if (m.id !== masterId) return m;
        if (!childId) return updater(m) as MasterExp;
        return {
          ...m,
          hijos: m.hijos.map((h) =>
            h.id === childId ? (updater(h) as ChildExp) : h,
          ),
        };
      }),
    );
  };
  const handleReqChange = (
    masterId: string,
    childId: string | null,
    reqId: string,
    patch: Partial<ReqData>,
  ) => {
    updateMasterOrChild(masterId, childId, (target) => {
      let _a;
      return {
        ...{ ...{}, ...target },
        ...{
          requisitos: {
            ...{ ...{}, ...target.requisitos },
            ...{
              [reqId]: {
                ...{
                  ...{},
                  ...(((_a = target.requisitos) == null
                    ? void 0
                    : _a[reqId]) || {
                    estado: "na",
                    nota: "",
                    validFrom: "",
                    validTo: "",
                    enlaceDoc: "",
                    override: false,
                  }),
                },
                ...patch,
              },
            },
          },
        },
      };
    });
  };
  const handleMetaChange = (
    masterId: string,
    childId: string | null,
    field: string,
    value: string,
  ) => {
    updateMasterOrChild(masterId, childId, (target) => ({
      ...{ ...{}, ...target },
      ...{
        metadatos: { ...{ ...{}, ...target.metadatos }, ...{ [field]: value } },
      },
    }));
  };
  const handleToggleOverride = (
    masterId: string,
    childId: string | null,
    reqId: string,
    parentReqData: Partial<ReqData>,
    enableOverride: boolean,
  ) => {
    handleReqChange(masterId, childId, reqId, {
      ...{
        override: enableOverride,
      },
      ...(enableOverride
        ? {
            estado: parentReqData.estado || "pendiente",
            nota: parentReqData.nota || "",
          }
        : {}),
    });
    showToast(
      enableOverride
        ? "Requisito desacoplado para evaluaci\xF3n independiente."
        : "Requisito restaurado a herencia del Padre.",
    );
  };
  const handleAddAdhoc = (masterId: string, childId: string | null) => {
    if (!newAdhocText.trim()) return;
    const item: CustomReq = {
      id: `ADHOC-${Date.now()}`,
      name: newAdhocText.trim(),
      critical: newAdhocCrit,
      estado: "pendiente",
      nota: "",
    };
    updateMasterOrChild(masterId, childId, (target) => ({
      ...{ ...{}, ...target },
      ...{
        requisitosPersonalizados: [
          ...(target.requisitosPersonalizados || []),
          item,
        ],
      },
    }));
    setNewAdhocText("");
    setNewAdhocCrit(false);
    showToast("Requisito espec\xEDfico agregado.");
  };
  const buildOficioText = (master: MasterExp | null | undefined) => {
    if (!master) return "";
    const isParent =
      master.tipo === "marco_funciones" || master.tipo === "itinerante";
    const parentFaltantes = activeCatalog
      .filter((r) => {
        if (isParent && !isReqInheritedByChild(r, master.tipo)) return false;
        const res = resolveReqState(master, r, null);
        return (
          res.estado === "pendiente" ||
          res.estado === "observaciones" ||
          res.coverageAlert
        );
      })
      .map((r) => {
        const res = resolveReqState(master, r, null);
        return {
          id: r.id,
          name: r.name,
          estado: res.estado,
          nota: res.nota,
          coverageAlert: res.coverageAlert,
          validFrom: res.validFrom,
          validTo: res.validTo,
        };
      });
    let body = "";
    if (!isParent) {
      body =
        parentFaltantes.length === 0
          ? "\u2713 Todos los requisitos aplicables para este expediente se encuentran aprobados o en tr\xE1mite sin pendientes de subsanaci\xF3n."
          : parentFaltantes
              .map(
                (f, idx) =>
                  `${idx + 1}- ${f.name}${f.coverageAlert ? ` [SIN COBERTURA DE VIGENCIA: ${f.validFrom || "?"} a ${f.validTo || "?"}]` : f.estado === "observaciones" ? " [SUBSANAR OBSERVACI\xD3N]" : ""}${
                    f.nota
                      ? `
Observaci\xF3n: ${f.nota}`
                      : ""
                  }`,
              )
              .join("\n");
    } else {
      body += `SECCI\xD3N I. REQUISITOS TRANSVERSALES DEL RECINTO / OPERADOR (${master.startDate} al ${master.endDate}):
`;
      body +=
        parentFaltantes.length === 0
          ? "  \u2713 Sin requisitos transversales pendientes.\n"
          : parentFaltantes
              .map(
                (f, idx) =>
                  `  ${idx + 1}. ${f.name}${f.coverageAlert ? ` [VIGENCIA INCOMPLETA: ${f.validFrom || "?"} a ${f.validTo || "?"}]` : ""}${f.nota ? ` \u2014 Obs: ${f.nota}` : ""}`,
              )
              .join("\n") + "\n";
      body += `
SECCI\xD3N II. DESGLOSE FECHA POR FECHA DE REQUISITOS ESPEC\xCDFICOS (PULEP, REPERTORIO, DERECHOS DE AUTOR, RENTAS / TERRITORIALES):
`;
      master.hijos
        .filter((h) => !h.externalJurisdiction)
        .forEach((h) => {
          const childFaltantes = activeCatalog.filter((r) => {
            const res = resolveReqState(h, r, master);
            if (res.inherited && !res.coverageAlert) return false;
            return (
              res.estado === "pendiente" ||
              res.estado === "observaciones" ||
              res.coverageAlert
            );
          });
          if (childFaltantes.length > 0) {
            body += `
  \u25B8 ${h.fecha} | ${h.nombre} (${h.escenario}):
`;
            childFaltantes.forEach((r) => {
              const res = resolveReqState(h, r, master);
              body += `     - ${r.name}${res.coverageAlert ? " [SIN COBERTURA DE VIGENCIA DEL PADRE PARA ESTA FECHA]" : ""}${res.nota ? ` (${res.nota})` : ""}
`;
            });
          }
        });
    }
    return `ALCALD\xCDA DE MANIZALES
Secretar\xEDa del Interior
Unidad de Seguridad Ciudadana

Al responder citar: ${master.metadatos.oficioRespuesta || "S-CO-SINT-USC-2026-XXXXX"}
GED: ${master.metadatos.radicadoGed || "I-TRA-SINT-2026-XXXXX"}
Manizales, ${new Date().toLocaleDateString("es-CO", { year: "numeric", month: "long", day: "numeric" })}

Se\xF1or(a)
${master.metadatos.repLegal || master.metadatos.productor || "[NOMBRE REPRESENTANTE LEGAL / PRODUCTOR]"}
${
  master.metadatos.productor
    ? `${master.metadatos.productor}
`
    : ""
}Correo Electr\xF3nico: ${master.metadatos.correo || "[CORREO ELECTR\xD3NICO]"}
Ciudad

Asunto: Solicitud Evento Denominado "${master.nombre.toUpperCase()}" (${EXPEDIENTE_TYPES[master.tipo].label})

En atenci\xF3n al asunto de la referencia, comedidamente me permito informarle que una vez analizada su petici\xF3n respecto al evento "${master.nombre}", programado ${master.startDate === master.endDate ? `para el d\xEDa ${master.startDate}` : `del ${master.startDate} al ${master.endDate}`}, en ${master.escenario}, horario ${master.horario}; es pertinente allegar y/o subsanar ante este Despacho (adjuntar al radicado ${master.metadatos.radicadoGed || "correspondiente"}) los siguientes requisitos:

${body}

Nota sobre Plan de Fiebre Amarilla: Solicitar y gestionar el formato mediante correo electr\xF3nico a eventosfiebreamarillamzl@gmail.com (Secretar\xEDa de Salud P\xFAblica de Manizales).
${
  master.metadatos.fechaLimite
    ? `Plazo l\xEDmite de subsanaci\xF3n: ${master.metadatos.fechaLimite}.
`
    : ""
}
Cordial Saludo,

ASMED HEREDIA RAM\xCDREZ
Jefe Unidad de Seguridad Ciudadana
Secretar\xEDa del Interior
Alcald\xEDa de Manizales`;
  };
  const handleExportCSV = () => {
    const headers = [
      "ID",
      "Tipo",
      "Padre",
      "Fecha / Rango",
      "Evento",
      "Escenario",
      "Perfil",
      "Jurisdicci\xF3n Externa",
      "Radicado GED",
      "Productor",
      "% Cumplimiento",
      "Bloqueantes",
      "Alertas Vigencia",
      ...activeCatalog.map((r) => `${r.id} ${r.shortName}`),
    ];
    const esc = (v: unknown) =>
      `"${String(v != null ? v : "").replace(/"/g, '""')}"`;
    const rows: unknown[][] = [];
    mastersComputed.forEach((m) => {
      let _a;
      if (m.tipo === "continuo" || m.tipo === "unico") {
        rows.push([
          m.id,
          EXPEDIENTE_TYPES[m.tipo].label,
          "",
          m.startDate === m.endDate
            ? m.startDate
            : `${m.startDate} a ${m.endDate}`,
          m.nombre,
          m.escenario,
          (_a = PERFILES_MAP[m.perfil]) == null ? void 0 : _a.label,
          "No",
          m.metadatos.radicadoGed,
          m.metadatos.productor,
          `${m.metrics.porcentaje}%`,
          m.metrics.bloqueosCriticos,
          m.metrics.coverageAlerts,
          ...activeCatalog.map((r) => {
            let _a2;
            return (
              ((_a2 = ESTADOS[resolveReqState(m, r, null).estado]) == null
                ? void 0
                : _a2.label) || "N/A"
            );
          }),
        ]);
      } else {
        m.hijos.forEach((h) => {
          let _a2;
          rows.push([
            h.id,
            `Hijo (${EXPEDIENTE_TYPES[m.tipo].short})`,
            m.nombre,
            h.fecha,
            h.nombre,
            h.escenario,
            (_a2 = PERFILES_MAP[m.perfil]) == null ? void 0 : _a2.label,
            h.externalJurisdiction ? "S\xED (Solo Coordinaci\xF3n)" : "No",
            h.metadatos.radicadoGed || m.metadatos.radicadoGed,
            h.metadatos.productor || m.metadatos.productor,
            `${h.metrics.porcentaje}%`,
            h.metrics.bloqueosCriticos,
            h.metrics.coverageAlerts,
            ...activeCatalog.map((r) => {
              let _a3;
              const res = resolveReqState(h, r, m);
              return `${((_a3 = ESTADOS[res.estado]) == null ? void 0 : _a3.label) || "N/A"}${res.coverageAlert ? " [SIN COBERTURA]" : res.inherited ? " (Heredado)" : ""}`;
            }),
          ]);
        });
      }
    });
    const csv =
      "\uFEFF" + [headers, ...rows].map((r) => r.map(esc).join(";")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Feria70_Manizales_Jerarquico_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Reporte Excel/CSV exportado.");
  };
  const handleExportJSON = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          { version: "v3_jerarquico", catalog, masters, decreto },
          null,
          2,
        ),
      ],
      {
        type: "application/json",
      },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Respaldo_Feria70_Jerarquico_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Respaldo JSON descargado.");
  };
  const handleImportJSON = (e: ChangeEvent<HTMLInputElement>) => {
    let _a;
    const file = (_a = e.target.files) == null ? void 0 : _a[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt: ProgressEvent<FileReader>) => {
      try {
        const parsed = JSON.parse(String(evt.target?.result ?? ""));
        if (Array.isArray(parsed.masters) && Array.isArray(parsed.catalog)) {
          const nextDecreto = parsed.decreto ?? decreto;
          setCatalog(parsed.catalog);
          setMasters(parsed.masters);
          if (parsed.decreto) setDecreto(parsed.decreto);
          submitSave({
            catalog: parsed.catalog,
            masters: parsed.masters,
            decreto: nextDecreto,
          });
          showToast("Respaldo JSON importado correctamente.");
        } else {
          showToast("Archivo JSON inv\xE1lido.", "error");
        }
      } catch {
        showToast("Error al leer JSON.", "error");
      }
    };
    reader.readAsText(file);
    (e.target as HTMLInputElement).value = "";
  };
  const handleRestoreBase = () => {
    const freshCat = buildInitialCatalog();
    const freshMasters = buildInitialDataset(freshCat);
    setCatalog(freshCat);
    setMasters(freshMasters);
    drawerSnapshotRef.current = null;
    setDrawerTarget(null);
    setConfirmResetOpen(false);
    showToast("Base V13 restaurada (84 maestros + 78 hijos).");
    submitSave({ catalog: freshCat, masters: freshMasters, decreto });
  };
  const activeDrawerMaster = drawerTarget
    ? mastersComputed.find((m) => m.id === drawerTarget.masterId)
    : null;
  const activeDrawerChild: ComputedChild | null =
    activeDrawerMaster && drawerTarget?.childId
      ? (activeDrawerMaster.hijos.find((h) => h.id === drawerTarget.childId) ??
        null)
      : null;
  const decretoInfo =
    DECRETO_ESTADOS.find((d) => d.key === decreto.estado) || DECRETO_ESTADOS[0];
  const matrixTotalPages = Math.max(
    1,
    Math.ceil(matrixRows.length / MATRIX_PAGE_SIZE),
  );
  const paginatedMatrix = matrixRows.slice(
    (matrixPage - 1) * MATRIX_PAGE_SIZE,
    matrixPage * MATRIX_PAGE_SIZE,
  );
  const closeDrawer = (discard = true) => {
    const snapshot = drawerSnapshotRef.current;
    if (discard && snapshot && !savingRef.current) {
      payloadRef.current = snapshot;
      setCatalog(snapshot.catalog);
      setMasters(snapshot.masters);
      setDecreto(snapshot.decreto);
      setIsDirty(!sameSavePayload(snapshot, savedPayloadRef.current));
    }
    drawerSnapshotRef.current = null;
    setDrawerTarget(null);
  };
  const closeDecretoModal = (discard = true) => {
    const snapshot = decretoSnapshotRef.current;
    if (discard && snapshot && !savingRef.current) {
      const restored = { ...payloadRef.current, decreto: snapshot };
      payloadRef.current = restored;
      setDecreto(snapshot);
      setIsDirty(!sameSavePayload(restored, savedPayloadRef.current));
    }
    decretoSnapshotRef.current = null;
    setDecretoModalOpen(false);
  };
  const handleDecretoSaveAndClose = () => {
    decretoSnapshotRef.current = null;
    setDecretoModalOpen(false);
    if (isDirty) submitSave();
  };
  React.useEffect(() => {
    if (Boolean(activeDrawerMaster) && drawerSnapshotRef.current === null) {
      drawerSnapshotRef.current = payloadRef.current;
    }
  }, [activeDrawerMaster]);
  React.useEffect(() => {
    if (decretoModalOpen && decretoSnapshotRef.current === null) {
      decretoSnapshotRef.current = payloadRef.current.decreto;
    }
  }, [decretoModalOpen]);
  const drawerDialogRef = useDialogA11y(Boolean(activeDrawerMaster), () =>
    closeDrawer(true),
  );
  const decretoDialogRef = useDialogA11y(decretoModalOpen, () =>
    closeDecretoModal(true),
  );
  const crudDialogRef = useDialogA11y(Boolean(crudModal), () =>
    setCrudModal(null),
  );
  const deleteDialogRef = useDialogA11y(Boolean(deleteConfirm), () =>
    setDeleteConfirm(null),
  );
  const resetDialogRef = useDialogA11y(confirmResetOpen, () =>
    setConfirmResetOpen(false),
  );
  React.useEffect(() => {
    if (!dataMenuOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (dataMenuRef.current?.contains(target)) return;
      if (dataMenuButtonRef.current?.contains(target)) return;
      setDataMenuOpen(false);
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [dataMenuOpen]);
  React.useEffect(() => {
    if (!dataMenuOpen) return;
    const firstItem =
      dataMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    firstItem?.focus();
  }, [dataMenuOpen]);
  const handleDataMenuKeyDown = (e: React.KeyboardEvent) => {
    if (!dataMenuOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setDataMenuOpen(true);
      }
      return;
    }
    const menu = dataMenuRef.current;
    if (!menu) return;
    const items = Array.from(
      menu.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const nextIndex =
        currentIndex < 0 || currentIndex >= items.length - 1
          ? 0
          : currentIndex + 1;
      items[nextIndex].focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prevIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
      items[prevIndex].focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDataMenuOpen(false);
      dataMenuButtonRef.current?.focus();
    } else if (e.key === "Tab") {
      setDataMenuOpen(false);
      dataMenuButtonRef.current?.focus();
    }
  };
  const handleTabKeyboard = (
    e: React.KeyboardEvent<HTMLElement>,
    options: { value: string; elementId: string }[],
    activeValue: string,
    activate: (value: string) => void,
  ) => {
    const currentIndex = options.findIndex((o) => o.value === activeValue);
    if (currentIndex === -1) return;
    let nextIndex = -1;
    if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % options.length;
    else if (e.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = options.length - 1;
    if (nextIndex === -1) return;
    e.preventDefault();
    const next = options[nextIndex];
    activate(next.value);
    document.getElementById(next.elementId)?.focus();
  };
  return React.createElement(
    "div",
    {
      className:
        "min-h-screen w-full bg-[#f1f5f9] text-slate-800 font-sans flex flex-col",
    },
    toast &&
      React.createElement(
        "div",
        {
          role: "status",
          "aria-live": "polite",
          "aria-atomic": "true",
          className: `fixed bottom-5 right-5 z-50 px-4 py-3 rounded-surface shadow-raised border flex items-center gap-2 text-xs font-semibold ${toast.type === "error" ? "bg-rose-700 text-white border-rose-800" : "bg-[#0f172a] text-white border-slate-700"}`,
        },
        toast.type === "error"
          ? React.createElement(CircleAlert, {
              className: "w-4 h-4 text-rose-200",
            })
          : React.createElement(CircleCheck, {
              className: "w-4 h-4 text-emerald-400",
            }),
        toast.msg,
      ),
    React.createElement(
      "header",
      {
        className: "bg-[#0f172a] text-white shadow-raised top-0 z-30 sm:sticky",
      },
      React.createElement(
        "div",
        {
          className:
            "max-w-[1660px] mx-auto px-4 sm:px-6 py-3 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3",
        },
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement(
            "div",
            {
              className:
                "w-10 h-10 rounded-surface bg-gradient-to-br from-[#1e3a8a] to-emerald-600 flex items-center justify-center border border-white/15 shrink-0",
            },
            React.createElement(Building2, { className: "w-5 h-5 text-white" }),
          ),
          React.createElement(
            "div",
            null,
            React.createElement(
              "div",
              { className: "flex items-center gap-2 flex-wrap" },
              React.createElement(
                "h1",
                { className: "text-sm sm:text-base font-bold tracking-tight" },
                "Alcald\xEDa de Manizales \xB7 Secretar\xEDa del Interior \u2014 Control Feria 70\xB0 (2027)",
              ),
              React.createElement(
                "span",
                {
                  role: "status",
                  "aria-live": "polite",
                  className: `inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border ${saveStatus === "error" ? "bg-rose-500/20 text-rose-200 border-rose-400/30" : saveStatus === "saving" ? "bg-sky-500/20 text-sky-200 border-sky-400/30" : isDirty ? "bg-amber-500/20 text-amber-200 border-amber-400/30" : "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"}`,
                },
                React.createElement(Save, { className: "w-3 h-3" }),
                saveStatus === "saving"
                  ? "Guardando…"
                  : saveStatus === "error"
                    ? "Error al guardar"
                    : isDirty
                      ? "Cambios sin guardar"
                      : saveStatus === "saved"
                        ? "Guardado"
                        : "Sin cambios",
              ),
            ),
            React.createElement(
              "p",
              { className: "text-xs text-slate-300" },
              "Unidad de Seguridad Ciudadana \xB7 Arquitectura Jer\xE1rquica Padre\u2013Hijo (Base V13 \xB7 2 al 10 de enero de 2027)",
            ),
          ),
        ),
        React.createElement(
          "div",
          { className: "relative flex items-center gap-2 flex-wrap" },
          React.createElement(
            "button",
            {
              type: "button",
              onClick: () => submitSave(),
              disabled: saveStatus === "saving" || !isDirty,
              className: `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-bold border motion-safe:transition ${isDirty && saveStatus !== "saving" ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500" : "bg-white/10 text-slate-300 border-white/15 cursor-not-allowed"}`,
              title: "Guardar los cambios pendientes",
            },
            React.createElement(Save, { className: "w-3.5 h-3.5" }),
            saveStatus === "saving" ? "Guardando…" : "Guardar cambios",
          ),
          React.createElement(
            "button",
            {
              onClick: () => setDecretoModalOpen(true),
              className: `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold border motion-safe:transition ${decretoInfo.color}`,
              title:
                "Clic para actualizar estado del Decreto Municipal de Horarios Extendidos",
            },
            React.createElement(ScrollText, { className: "w-3.5 h-3.5" }),
            React.createElement(
              "span",
              null,
              "Decreto Horarios: ",
              decretoInfo.label,
            ),
          ),
          React.createElement(
            "button",
            {
              ref: dataMenuButtonRef,
              id: "header-data-trigger",
              type: "button",
              "aria-haspopup": "menu",
              "aria-expanded": dataMenuOpen,
              "aria-controls": "header-data-menu",
              onClick: () => setDataMenuOpen((prev) => !prev),
              onKeyDown: handleDataMenuKeyDown,
              className:
                "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-control text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15",
              title: "Exportar, importar o restaurar datos",
            },
            React.createElement(Download, { className: "w-3.5 h-3.5" }),
            "Datos",
            React.createElement(ChevronDown, {
              className: `w-3.5 h-3.5 motion-safe:transition-transform ${dataMenuOpen ? "rotate-180" : ""}`,
            }),
          ),
          dataMenuOpen &&
            React.createElement(
              "div",
              {
                ref: dataMenuRef,
                id: "header-data-menu",
                role: "menu",
                "aria-labelledby": "header-data-trigger",
                onKeyDown: handleDataMenuKeyDown,
                className:
                  "absolute right-0 top-full mt-2 w-56 z-50 bg-white text-slate-800 rounded-surface shadow-overlay border border-slate-200 py-1 flex flex-col",
              },
              React.createElement(
                "button",
                {
                  type: "button",
                  role: "menuitem",
                  onClick: () => {
                    setDataMenuOpen(false);
                    handleExportCSV();
                  },
                  className:
                    "w-full text-left px-3 py-2 text-xs font-semibold hover:bg-slate-100 flex items-center gap-2 focus:bg-slate-100 focus:outline-none",
                },
                React.createElement(Download, { className: "w-3.5 h-3.5" }),
                "Exportar Excel/CSV",
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  role: "menuitem",
                  onClick: () => {
                    setDataMenuOpen(false);
                    handleExportJSON();
                  },
                  className:
                    "w-full text-left px-3 py-2 text-xs font-semibold hover:bg-slate-100 flex items-center gap-2 focus:bg-slate-100 focus:outline-none",
                },
                React.createElement(Download, { className: "w-3.5 h-3.5" }),
                "Exportar JSON",
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  role: "menuitem",
                  onClick: () => {
                    setDataMenuOpen(false);
                    fileInputRef.current?.click();
                  },
                  className:
                    "w-full text-left px-3 py-2 text-xs font-semibold hover:bg-slate-100 flex items-center gap-2 focus:bg-slate-100 focus:outline-none",
                },
                React.createElement(Upload, { className: "w-3.5 h-3.5" }),
                "Importar JSON",
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  role: "menuitem",
                  onClick: () => {
                    setDataMenuOpen(false);
                    setConfirmResetOpen(true);
                  },
                  className:
                    "w-full text-left px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2 focus:bg-rose-50 focus:outline-none",
                },
                React.createElement(RotateCcw, { className: "w-3.5 h-3.5" }),
                "Restaurar V13",
              ),
            ),
          React.createElement("input", {
            ref: fileInputRef,
            type: "file",
            "aria-label": "Importar respaldo JSON",
            accept: ".json",
            onChange: handleImportJSON,
            className: "hidden",
          }),
          React.createElement(
            "button",
            {
              onClick: () => {
                clearStoredToken();
                router.replace("/login");
                router.refresh();
              },
              className:
                "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-control text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15",
              title: "Cerrar sesión",
            },
            React.createElement(LogOut, { className: "w-3.5 h-3.5" }),
            " Salir",
          ),
        ),
      ),
      React.createElement(
        "div",
        { className: "bg-[#0b1220] border-t border-white/10" },
        React.createElement(
          "div",
          {
            role: "tablist",
            "aria-label": "Secciones principales",
            tabIndex: 0,
            className:
              "max-w-[1660px] w-full mx-auto px-4 sm:px-6 flex flex-wrap sm:flex-nowrap sm:overflow-x-auto items-center gap-0.5 sm:gap-1",
          },
          MAIN_TABS.map((t) => {
            const Icon2 = t.icon;
            const active = activeTab === t.id;
            return React.createElement(
              "button",
              {
                key: t.id,
                type: "button",
                role: "tab",
                id: `tab-${t.id}`,
                "aria-label": t.label,
                "aria-selected": active,
                "aria-controls": `panel-${t.id}`,
                tabIndex: active ? 0 : -1,
                onClick: () => setActiveTab(t.id),
                onKeyDown: (e) =>
                  handleTabKeyboard(
                    e,
                    MAIN_TAB_OPTIONS,
                    activeTab,
                    setActiveTab,
                  ),
                className: `px-2.5 py-2 text-xs sm:px-3.5 sm:py-2.5 sm:text-sm font-semibold flex flex-1 sm:flex-none justify-center items-center gap-1.5 border-b-2 motion-safe:transition whitespace-nowrap ${active ? "border-emerald-400 text-white bg-white/5" : "border-transparent text-slate-400 hover:text-white"}`,
              },
              React.createElement(Icon2, { className: "w-4 h-4 shrink-0" }),
              React.createElement("span", { className: "sm:hidden" }, t.short),
              React.createElement(
                "span",
                { className: "hidden sm:inline" },
                t.label,
              ),
            );
          }),
        ),
      ),
    ),
    React.createElement(
      "main",
      {
        className:
          "max-w-[1660px] w-full mx-auto px-4 sm:px-6 py-5 flex-1 space-y-5",
      },
      React.createElement(
        "p",
        { className: "text-xs font-semibold text-slate-600" },
        contextCaption,
      ),
      React.createElement(
        "section",
        { className: "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3" },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-surface p-3.5 border border-slate-200 shadow-surface",
          },
          React.createElement(
            "div",
            { className: "text-xs font-bold uppercase text-slate-500" },
            "Expedientes Maestros",
          ),
          React.createElement(
            "div",
            {
              className:
                "text-2xl font-extrabold tabular-nums text-[#0f172a] mt-1",
            },
            kpis.totalMaestros,
          ),
          React.createElement(
            "div",
            { className: "text-xs text-slate-500" },
            scopedTipoBreakdown,
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-surface p-3.5 border border-slate-200 shadow-surface",
          },
          React.createElement(
            "div",
            { className: "text-xs font-bold uppercase text-slate-500" },
            "Sub-funciones Hijas",
          ),
          React.createElement(
            "div",
            {
              className:
                "text-2xl font-extrabold tabular-nums text-indigo-700 mt-1",
            },
            kpis.totalHijos,
          ),
          React.createElement(
            "div",
            { className: "text-xs text-slate-500" },
            "Heredan documentos del Padre",
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-surface p-3.5 border border-emerald-200 shadow-surface",
          },
          React.createElement(
            "div",
            { className: "text-xs font-bold uppercase text-emerald-700" },
            "Aptos para Permiso",
          ),
          React.createElement(
            "div",
            {
              className:
                "text-2xl font-extrabold tabular-nums text-emerald-700 mt-1",
            },
            kpis.aptos,
          ),
          React.createElement(
            "div",
            { className: "text-xs text-emerald-700" },
            "100% requisitos y vigencias",
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-surface p-3.5 border border-rose-200 shadow-surface",
          },
          React.createElement(
            "div",
            { className: "text-xs font-bold uppercase text-rose-700" },
            "Bloqueantes Cr\xEDticos",
          ),
          React.createElement(
            "div",
            {
              className:
                "text-2xl font-extrabold tabular-nums text-rose-700 mt-1",
            },
            kpis.conBloqueantes,
          ),
          React.createElement(
            "div",
            { className: "text-xs text-rose-700" },
            "Excluye jurisdicci\xF3n externa",
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-surface p-3.5 border border-amber-200 shadow-surface",
          },
          React.createElement(
            "div",
            { className: "text-xs font-bold uppercase text-amber-700" },
            "Alertas de Vigencia",
          ),
          React.createElement(
            "div",
            {
              className:
                "text-2xl font-extrabold tabular-nums text-amber-700 mt-1",
            },
            kpis.alertasVigencia,
          ),
          React.createElement(
            "div",
            { className: "text-xs text-amber-700" },
            "Documentos sin cobertura de fecha",
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-surface p-3.5 border border-sky-200 shadow-surface",
          },
          React.createElement(
            "div",
            { className: "text-xs font-bold uppercase text-sky-700" },
            "Jurisdicci\xF3n Externa",
          ),
          React.createElement(
            "div",
            {
              className:
                "text-2xl font-extrabold tabular-nums text-sky-700 mt-1",
            },
            kpis.externos,
          ),
          React.createElement(
            "div",
            { className: "text-xs text-sky-700" },
            "Solo coordinaci\xF3n (Reinado)",
          ),
        ),
      ),
      activeTab === "agenda" &&
        React.createElement(
          "section",
          {
            id: "panel-agenda",
            role: "tabpanel",
            "aria-labelledby": "tab-agenda",
            className: "space-y-4",
          },
          React.createElement(
            "div",
            {
              className:
                "bg-white rounded-surface border border-slate-200 shadow-surface p-4 space-y-3",
            },
            React.createElement(
              "div",
              {
                tabIndex: 0,
                "aria-label": "Fechas de la feria",
                className: "flex items-center gap-1.5 overflow-x-auto pb-1",
              },
              FERIA_DATES.map((d) => {
                const info = dateSummaries[d.date] || { count: 0, blocked: 0 };
                const active = selectedDate === d.date;
                return React.createElement(
                  "button",
                  {
                    key: d.date,
                    onClick: () => setSelectedDate(d.date),
                    className: `px-3 py-2 rounded-control text-xs font-semibold border motion-safe:transition whitespace-nowrap flex items-center gap-1.5 ${active ? "bg-[#1e3a8a] text-white border-[#1e3a8a]" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"}`,
                  },
                  React.createElement("span", null, d.label),
                  React.createElement(
                    "span",
                    {
                      className: `px-1.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${active ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"}`,
                    },
                    info.count,
                  ),
                  info.blocked > 0 &&
                    React.createElement("span", {
                      className: "w-2 h-2 rounded-full bg-rose-500",
                      role: "img",
                      "aria-label": `${info.blocked} con bloqueantes`,
                      title: `${info.blocked} con bloqueantes`,
                    }),
                );
              }),
            ),
            React.createElement(
              "div",
              {
                className:
                  "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5",
              },
              React.createElement(
                "div",
                { className: "relative" },
                React.createElement(Search, {
                  className:
                    "w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2",
                }),
                React.createElement("input", {
                  type: "text",
                  "aria-label": "Buscar evento, artista o radicado GED",
                  value: searchQuery,
                  onChange: (e) =>
                    setSearchQuery((e.target as HTMLInputElement).value),
                  placeholder: "Buscar evento, artista, GED...",
                  className:
                    "w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-control",
                }),
              ),
              React.createElement(
                "select",
                {
                  "aria-label": "Filtrar por tipo de expediente",
                  value: filterTipo,
                  onChange: (e) =>
                    setFilterTipo((e.target as HTMLInputElement).value),
                  className:
                    "px-2.5 py-2 text-xs border border-slate-200 rounded-control bg-white",
                },
                React.createElement("option", { value: "ALL" }, "Tipo: Todos"),
                Object.values(EXPEDIENTE_TYPES).map((t) =>
                  React.createElement(
                    "option",
                    { key: t.id, value: t.id },
                    t.short,
                  ),
                ),
              ),
              React.createElement(
                "select",
                {
                  "aria-label": "Filtrar por perfil",
                  value: filterPerfil,
                  onChange: (e) =>
                    setFilterPerfil((e.target as HTMLInputElement).value),
                  className:
                    "px-2.5 py-2 text-xs border border-slate-200 rounded-control bg-white",
                },
                React.createElement(
                  "option",
                  { value: "ALL" },
                  "Perfil: Todos",
                ),
                PERFIL_KEYS.map((pk) =>
                  React.createElement(
                    "option",
                    { key: pk, value: pk },
                    PERFILES_MAP[pk].label,
                  ),
                ),
              ),
              React.createElement(
                "select",
                {
                  "aria-label": "Filtrar por semáforo",
                  value: filterSemaforo,
                  onChange: (e) =>
                    setFilterSemaforo((e.target as HTMLInputElement).value),
                  className:
                    "px-2.5 py-2 text-xs border border-slate-200 rounded-control bg-white",
                },
                React.createElement(
                  "option",
                  { value: "ALL" },
                  "Sem\xE1foro: Todos",
                ),
                React.createElement(
                  "option",
                  { value: "bloqueado" },
                  "Con Bloqueantes Cr\xEDticos",
                ),
                React.createElement(
                  "option",
                  { value: "vigencia" },
                  "Con Alerta de Vigencia",
                ),
                React.createElement(
                  "option",
                  { value: "apto" },
                  "Aptos para Permiso (100%)",
                ),
              ),
              React.createElement(
                "label",
                {
                  className:
                    "inline-flex items-center gap-2 px-3 py-2 text-xs border border-slate-200 rounded-control bg-slate-50 cursor-pointer font-medium text-slate-700",
                },
                React.createElement("input", {
                  type: "checkbox",
                  checked: hideExternal,
                  onChange: (e) =>
                    setHideExternal((e.target as HTMLInputElement).checked),
                }),
                "Ocultar Jurisdicci\xF3n Externa",
              ),
            ),
          ),
          agendaFilteredItems.length === 0
            ? renderEmptyState(
                "No hay eventos para esta fecha con los filtros aplicados.",
                "Probá cambiar la fecha o quitar filtros.",
              )
            : React.createElement(
                "div",
                {
                  className:
                    "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5",
                },
                agendaFilteredItems.map((item) => {
                  const typeInfo = EXPEDIENTE_TYPES[item.tipo];
                  const m = item.metrics;
                  return React.createElement(
                    "button",
                    {
                      key: item.key,
                      type: "button",
                      onClick: () => {
                        setDrawerTarget({
                          masterId: item.masterId,
                          childId: item.childId,
                        });
                        setExpandedReqId(null);
                      },
                      className:
                        "w-full text-left bg-white rounded-surface border border-slate-200 hover:border-[#1e3a8a] shadow-surface hover:shadow-raised motion-safe:transition cursor-pointer p-4 flex flex-col justify-between gap-3 group",
                    },
                    React.createElement(
                      "div",
                      { className: "space-y-2" },
                      React.createElement(
                        "div",
                        {
                          className:
                            "flex items-center justify-between gap-1.5 flex-wrap",
                        },
                        React.createElement(
                          "span",
                          {
                            className: `text-xs font-bold px-2 py-0.5 rounded-control border ${typeInfo.badge}`,
                          },
                          item.badgeText,
                        ),
                        item.externalJurisdiction
                          ? React.createElement(
                              "span",
                              {
                                className:
                                  "inline-flex items-center gap-1 text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 rounded-full",
                              },
                              React.createElement(Globe, {
                                className: "w-3 h-3",
                              }),
                              " Jurisdicci\xF3n Externa",
                            )
                          : m.coverageAlerts > 0
                            ? React.createElement(
                                "span",
                                {
                                  className:
                                    "inline-flex items-center gap-1 text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full",
                                },
                                React.createElement(CalendarRange, {
                                  className: "w-3 h-3",
                                }),
                                " Sin cobertura vigencia",
                              )
                            : null,
                      ),
                      React.createElement(
                        "div",
                        null,
                        React.createElement(
                          "h3",
                          {
                            className:
                              "font-bold text-sm text-[#0f172a] group-hover:text-[#1e3a8a] leading-snug",
                          },
                          item.nombre,
                        ),
                        item.parentName &&
                          React.createElement(
                            "div",
                            {
                              className:
                                "text-xs font-semibold text-indigo-700 flex items-center gap-1 mt-0.5",
                            },
                            React.createElement(GitBranch, {
                              className: "w-3 h-3",
                            }),
                            " Padre: ",
                            item.parentName,
                          ),
                        React.createElement(
                          "div",
                          {
                            className:
                              "mt-1 flex items-start gap-1.5 text-xs text-slate-600",
                          },
                          React.createElement(MapPin, {
                            className:
                              "w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5",
                          }),
                          React.createElement("span", null, item.escenario),
                        ),
                        React.createElement(
                          "div",
                          {
                            className:
                              "mt-0.5 flex items-center gap-1.5 text-xs text-slate-500",
                          },
                          React.createElement(Clock, {
                            className: "w-3.5 h-3.5 text-slate-500 shrink-0",
                          }),
                          React.createElement("span", null, item.horario),
                        ),
                      ),
                    ),
                    React.createElement(
                      "div",
                      {
                        className:
                          "pt-2.5 border-t border-slate-100 space-y-1.5",
                      },
                      item.externalJurisdiction
                        ? React.createElement(
                            "div",
                            { className: "text-xs text-sky-700 font-semibold" },
                            "Solo coordinaci\xF3n interinstitucional (fuera de Manizales)",
                          )
                        : React.createElement(
                            React.Fragment,
                            null,
                            React.createElement(
                              "div",
                              {
                                className:
                                  "flex items-center justify-between text-xs",
                              },
                              React.createElement(
                                "span",
                                {
                                  className:
                                    "font-bold text-slate-700 tabular-nums",
                                },
                                m.aprobados,
                                "/",
                                m.aplicables,
                                " (",
                                m.porcentaje,
                                "%)",
                              ),
                              m.apto
                                ? React.createElement(
                                    "span",
                                    {
                                      className:
                                        "text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200",
                                    },
                                    "APTO PARA PERMISO",
                                  )
                                : m.bloqueosCriticos > 0
                                  ? React.createElement(
                                      "span",
                                      {
                                        className:
                                          "text-xs font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200",
                                      },
                                      m.bloqueosCriticos,
                                      " bloqueantes",
                                    )
                                  : React.createElement(
                                      "span",
                                      {
                                        className:
                                          "text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200",
                                      },
                                      "En tr\xE1mite",
                                    ),
                            ),
                            React.createElement(
                              "div",
                              {
                                className:
                                  "w-full h-1.5 bg-slate-100 rounded-full overflow-hidden",
                              },
                              React.createElement("div", {
                                className: `h-full rounded-full ${m.apto ? "bg-emerald-500" : m.bloqueosCriticos > 0 ? "bg-rose-500" : "bg-blue-500"}`,
                                style: { width: `${m.porcentaje}%` },
                              }),
                            ),
                          ),
                    ),
                  );
                }),
              ),
        ),
      activeTab === "maestros" &&
        React.createElement(
          "section",
          {
            id: "panel-maestros",
            role: "tabpanel",
            "aria-labelledby": "tab-maestros",
            className: "space-y-4",
          },
          React.createElement(
            "div",
            {
              className:
                "bg-white rounded-surface border border-slate-200 p-3.5 flex flex-wrap items-center gap-2.5",
            },
            React.createElement(
              "div",
              { className: "relative flex-1 min-w-[220px]" },
              React.createElement(Search, {
                className:
                  "w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2",
              }),
              React.createElement("input", {
                type: "text",
                "aria-label": "Buscar expediente maestro o función hija",
                value: searchQuery,
                onChange: (e) =>
                  setSearchQuery((e.target as HTMLInputElement).value),
                placeholder:
                  "Filtrar expedientes maestros o funciones hijas...",
                className:
                  "w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-control",
              }),
            ),
            React.createElement(
              "select",
              {
                "aria-label": "Filtrar por tipo de expediente",
                value: filterTipo,
                onChange: (e) =>
                  setFilterTipo((e.target as HTMLInputElement).value),
                className:
                  "px-3 py-2 text-xs border border-slate-200 rounded-control bg-white",
              },
              React.createElement(
                "option",
                { value: "ALL" },
                "Todos los Tipos (84 Maestros)",
              ),
              Object.values(EXPEDIENTE_TYPES).map((t) =>
                React.createElement(
                  "option",
                  { key: t.id, value: t.id },
                  t.short,
                  " \u2014 ",
                  t.label,
                ),
              ),
            ),
          ),
          maestrosFiltered.length === 0
            ? renderEmptyState(
                "No hay expedientes que coincidan con la búsqueda o el filtro de tipo.",
                "Probá limpiar la búsqueda o seleccionar otro tipo.",
              )
            : ["marco_funciones", "itinerante", "continuo", "unico"]
                .filter((t) => filterTipo === "ALL" || filterTipo === t)
                .map((tipoKey) => {
                  const group = maestrosFiltered.filter(
                    (m) => m.tipo === tipoKey,
                  );
                  if (group.length === 0) return null;
                  const tInfo = EXPEDIENTE_TYPES[tipoKey as ExpedienteTipo];
                  return React.createElement(
                    "div",
                    {
                      key: tipoKey,
                      className:
                        "bg-white rounded-surface border border-slate-200 shadow-surface overflow-hidden",
                    },
                    React.createElement(
                      "div",
                      {
                        className:
                          "bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between",
                      },
                      React.createElement(
                        "div",
                        null,
                        React.createElement(
                          "span",
                          {
                            className: `text-xs font-bold px-2 py-0.5 rounded-control border mr-2 ${tInfo.badge}`,
                          },
                          tInfo.short,
                        ),
                        React.createElement(
                          "span",
                          { className: "text-sm font-bold text-[#0f172a]" },
                          tInfo.label,
                        ),
                        React.createElement(
                          "span",
                          { className: "text-xs text-slate-500 ml-2" },
                          "(",
                          group.length,
                          " expedientes)",
                        ),
                      ),
                    ),
                    React.createElement(
                      "div",
                      { className: "divide-y divide-slate-100" },
                      group.map((m) => {
                        const isParent = m.hijos.length > 0;
                        const expanded = Boolean(expandedParents[m.id]);
                        return React.createElement(
                          "div",
                          {
                            key: m.id,
                            className: "p-3.5 hover:bg-slate-50/70",
                          },
                          React.createElement(
                            "div",
                            {
                              className:
                                "flex flex-wrap items-center justify-between gap-2",
                            },
                            React.createElement(
                              "div",
                              {
                                className:
                                  "flex items-center gap-2.5 flex-1 min-w-[260px]",
                              },
                              isParent
                                ? React.createElement(
                                    "button",
                                    {
                                      type: "button",
                                      "aria-label": expanded
                                        ? `Colapsar funciones hijas de ${m.nombre}`
                                        : `Expandir funciones hijas de ${m.nombre}`,
                                      "aria-expanded": expanded,
                                      onClick: () =>
                                        setExpandedParents((p) => ({
                                          ...{ ...{}, ...p },
                                          ...{ [m.id]: !p[m.id] },
                                        })),
                                      className:
                                        "p-1 rounded-control bg-slate-100 hover:bg-slate-200 text-slate-700",
                                    },
                                    expanded
                                      ? React.createElement(ChevronDown, {
                                          className: "w-4 h-4",
                                        })
                                      : React.createElement(ChevronRight, {
                                          className: "w-4 h-4",
                                        }),
                                  )
                                : React.createElement("span", {
                                    className: "w-6",
                                  }),
                              React.createElement(
                                "div",
                                null,
                                React.createElement(
                                  "button",
                                  {
                                    onClick: () =>
                                      setDrawerTarget({
                                        masterId: m.id,
                                        childId: null,
                                      }),
                                    className:
                                      "font-bold text-sm text-[#0f172a] hover:text-[#1e3a8a] text-left",
                                  },
                                  m.nombre,
                                ),
                                React.createElement(
                                  "div",
                                  { className: "text-xs text-slate-500" },
                                  m.startDate === m.endDate
                                    ? m.startDate
                                    : `${m.startDate} al ${m.endDate}`,
                                  " \xB7 ",
                                  m.escenario,
                                  isParent &&
                                    React.createElement(
                                      "span",
                                      {
                                        className:
                                          "ml-2 font-semibold text-indigo-700",
                                      },
                                      "(",
                                      m.hijos.length,
                                      " funciones hijas)",
                                    ),
                                ),
                              ),
                            ),
                            React.createElement(
                              "div",
                              { className: "flex items-center gap-2" },
                              React.createElement(
                                "span",
                                {
                                  className:
                                    "text-xs font-bold text-slate-700 tabular-nums",
                                },
                                isParent ? "Marco Padre:" : "Avance:",
                                " ",
                                m.metrics.porcentaje,
                                "%",
                              ),
                              React.createElement(
                                "button",
                                {
                                  onClick: () => {
                                    setOficioTargetId(m.id);
                                    setActiveTab("oficios");
                                  },
                                  className:
                                    "px-2.5 py-1 rounded-control text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900",
                                },
                                isParent ? "Oficio Consolidado" : "Oficio",
                              ),
                              React.createElement(
                                "button",
                                {
                                  onClick: () =>
                                    setDrawerTarget({
                                      masterId: m.id,
                                      childId: null,
                                    }),
                                  className:
                                    "px-2.5 py-1 rounded-control text-xs font-bold bg-[#1e3a8a] hover:bg-blue-800 text-white",
                                },
                                "Auditar",
                              ),
                            ),
                          ),
                          isParent &&
                            expanded &&
                            React.createElement(
                              "div",
                              {
                                className:
                                  "mt-3 ml-8 border border-slate-200 rounded-control overflow-hidden",
                              },
                              React.createElement(
                                "table",
                                { className: "w-full text-left text-xs" },
                                React.createElement(
                                  "thead",
                                  {
                                    className:
                                      "bg-slate-100 text-slate-600 uppercase text-xs",
                                  },
                                  React.createElement(
                                    "tr",
                                    null,
                                    React.createElement(
                                      "th",
                                      { className: "py-2 px-3" },
                                      "Fecha",
                                    ),
                                    React.createElement(
                                      "th",
                                      { className: "py-2 px-3" },
                                      "Funci\xF3n Hija / Parada",
                                    ),
                                    React.createElement(
                                      "th",
                                      { className: "py-2 px-3" },
                                      "PULEP",
                                    ),
                                    React.createElement(
                                      "th",
                                      { className: "py-2 px-3" },
                                      "Estado / Vigencia",
                                    ),
                                    React.createElement(
                                      "th",
                                      { className: "py-2 px-3 text-right" },
                                      "Acci\xF3n",
                                    ),
                                  ),
                                ),
                                React.createElement(
                                  "tbody",
                                  {
                                    className:
                                      "divide-y divide-slate-100 bg-white",
                                  },
                                  m.hijos.map((h) =>
                                    React.createElement(
                                      "tr",
                                      {
                                        key: h.id,
                                        className: "hover:bg-slate-50",
                                      },
                                      React.createElement(
                                        "td",
                                        {
                                          className:
                                            "py-2 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap",
                                        },
                                        h.fecha,
                                      ),
                                      React.createElement(
                                        "td",
                                        { className: "py-2 px-3" },
                                        React.createElement(
                                          "div",
                                          {
                                            className:
                                              "font-semibold text-[#0f172a]",
                                          },
                                          h.nombre,
                                        ),
                                        React.createElement(
                                          "div",
                                          {
                                            className: "text-xs text-slate-500",
                                          },
                                          h.escenario,
                                        ),
                                      ),
                                      React.createElement(
                                        "td",
                                        {
                                          className:
                                            "py-2 px-3 font-mono tabular-nums text-xs text-slate-600",
                                        },
                                        h.pulepCode || "\u2014",
                                      ),
                                      React.createElement(
                                        "td",
                                        { className: "py-2 px-3" },
                                        h.externalJurisdiction
                                          ? React.createElement(
                                              "span",
                                              {
                                                className:
                                                  "text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200",
                                              },
                                              "Jurisdicci\xF3n Externa",
                                            )
                                          : h.metrics.coverageAlerts > 0
                                            ? React.createElement(
                                                "span",
                                                {
                                                  className:
                                                    "text-xs font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300",
                                                },
                                                "Sin cobertura del Padre",
                                              )
                                            : React.createElement(
                                                "span",
                                                {
                                                  className: `font-bold tabular-nums ${h.metrics.apto ? "text-emerald-700" : "text-rose-700"}`,
                                                },
                                                h.metrics.porcentaje,
                                                "% (",
                                                h.metrics.bloqueosCriticos,
                                                " bloq.)",
                                              ),
                                      ),
                                      React.createElement(
                                        "td",
                                        { className: "py-2 px-3 text-right" },
                                        React.createElement(
                                          "button",
                                          {
                                            onClick: () =>
                                              setDrawerTarget({
                                                masterId: m.id,
                                                childId: h.id,
                                              }),
                                            className:
                                              "text-[#1e3a8a] font-bold hover:underline",
                                          },
                                          "Abrir Hijo",
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                        );
                      }),
                    ),
                  );
                }),
        ),
      activeTab === "matriz" &&
        React.createElement(
          "section",
          {
            id: "panel-matriz",
            role: "tabpanel",
            "aria-labelledby": "tab-matriz",
            className:
              "bg-white rounded-surface border border-slate-200 shadow-surface overflow-hidden",
          },
          React.createElement(
            "div",
            {
              className:
                "p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 text-xs",
            },
            React.createElement(
              "div",
              { className: "flex flex-col gap-1.5" },
              React.createElement(
                "span",
                { className: "font-bold text-[#0f172a]" },
                "Clic en celda propia para ciclar estado \xB7 Borde punteado = Heredado del Padre",
              ),
              React.createElement(
                "div",
                {
                  className:
                    "flex items-center gap-3 flex-wrap text-xs font-medium text-slate-600 tabular-nums",
                },
                ESTADO_CYCLE.map((k) => {
                  const st = ESTADOS[k];
                  return React.createElement(
                    "span",
                    { key: k, className: "inline-flex items-center gap-1" },
                    React.createElement(
                      "span",
                      {
                        className: `inline-flex w-4 h-4 items-center justify-center rounded-control border font-bold ${st.cellClass}`,
                      },
                      st.symbol,
                    ),
                    st.label,
                  );
                }),
              ),
            ),
            React.createElement(
              "div",
              { className: "flex items-center gap-2" },
              React.createElement(
                "span",
                null,
                "P\xE1gina ",
                React.createElement("strong", null, matrixPage),
                " / ",
                React.createElement("strong", null, matrixTotalPages),
                " (",
                matrixRows.length,
                " filas)",
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  "aria-label": "Página anterior",
                  disabled: matrixPage <= 1,
                  onClick: () => setMatrixPage((p) => p - 1),
                  className:
                    "p-1 border rounded-control bg-white disabled:opacity-40",
                },
                React.createElement(ChevronLeft, { className: "w-4 h-4" }),
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  "aria-label": "Página siguiente",
                  disabled: matrixPage >= matrixTotalPages,
                  onClick: () => setMatrixPage((p) => p + 1),
                  className:
                    "p-1 border rounded-control bg-white disabled:opacity-40",
                },
                React.createElement(ChevronRight, { className: "w-4 h-4" }),
              ),
            ),
          ),
          matrixRows.length === 0
            ? renderEmptyState(
                "No hay filas para los filtros seleccionados.",
                "Probá ajustar la búsqueda o los filtros.",
              )
            : React.createElement(
                "div",
                {
                  tabIndex: 0,
                  "aria-label": "Tabla matriz de requisitos",
                  className: "overflow-x-auto max-h-[65vh]",
                },
                React.createElement(
                  "table",
                  { className: "w-full border-collapse text-xs" },
                  React.createElement(
                    "thead",
                    { className: "bg-[#0f172a] text-white sticky top-0 z-20" },
                    React.createElement(
                      "tr",
                      null,
                      React.createElement(
                        "th",
                        {
                          className:
                            "sticky left-0 z-30 bg-[#0f172a] text-left px-3 py-2.5 min-w-[260px] border-r border-white/15",
                        },
                        "Expediente / Funci\xF3n Hija",
                      ),
                      React.createElement(
                        "th",
                        {
                          className:
                            "px-2 py-2.5 text-center border-r border-white/15",
                        },
                        "%",
                      ),
                      activeCatalog.map((r) =>
                        React.createElement(
                          "th",
                          {
                            key: r.id,
                            title: `${r.id}: ${r.name}`,
                            className:
                              "px-1 py-2 text-center border-r border-white/10 min-w-[40px]",
                          },
                          React.createElement(
                            "div",
                            { className: "flex flex-col items-center" },
                            React.createElement("span", null, r.id),
                            r.critical &&
                              React.createElement("span", {
                                className:
                                  "w-1.5 h-1.5 rounded-full bg-rose-400 mt-0.5",
                              }),
                          ),
                        ),
                      ),
                    ),
                  ),
                  React.createElement(
                    "tbody",
                    { className: "divide-y divide-slate-200" },
                    paginatedMatrix.map((row) =>
                      React.createElement(
                        "tr",
                        { key: row.key, className: "hover:bg-slate-50" },
                        React.createElement(
                          "td",
                          {
                            className:
                              "sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200",
                          },
                          React.createElement(
                            "button",
                            {
                              onClick: () => {
                                let _a;
                                return setDrawerTarget({
                                  masterId: row.master.id,
                                  childId:
                                    ((_a = row.child) == null
                                      ? void 0
                                      : _a.id) || null,
                                });
                              },
                              className: "text-left block w-full group",
                            },
                            React.createElement(
                              "div",
                              {
                                className:
                                  "font-bold text-[#0f172a] group-hover:text-[#1e3a8a] truncate max-w-[240px]",
                              },
                              row.label,
                            ),
                            React.createElement(
                              "div",
                              {
                                className:
                                  "text-xs text-slate-500 tabular-nums truncate max-w-[240px]",
                              },
                              row.sublabel,
                            ),
                          ),
                        ),
                        React.createElement(
                          "td",
                          {
                            className:
                              "px-2 py-2 text-center font-bold tabular-nums border-r border-slate-200",
                          },
                          row.metrics.porcentaje,
                          "%",
                        ),
                        activeCatalog.map((r) => {
                          const res = resolveReqState(
                            row.child || row.master,
                            r,
                            row.child ? row.master : null,
                          );
                          const st = ESTADOS[res.estado] || ESTADOS.na;
                          const nextSt =
                            ESTADO_CYCLE[
                              (ESTADO_CYCLE.indexOf(res.estado) + 1) %
                                ESTADO_CYCLE.length
                            ];
                          return React.createElement(
                            "td",
                            {
                              key: r.id,
                              className:
                                "p-1 text-center border-r border-slate-100",
                            },
                            React.createElement(
                              "button",
                              {
                                onClick: () => {
                                  let _a, _b;
                                  if (res.inherited) {
                                    setDrawerTarget({
                                      masterId: row.master.id,
                                      childId:
                                        ((_a = row.child) == null
                                          ? void 0
                                          : _a.id) || null,
                                    });
                                  } else {
                                    handleReqChange(
                                      row.master.id,
                                      ((_b = row.child) == null
                                        ? void 0
                                        : _b.id) || null,
                                      r.id,
                                      { estado: nextSt },
                                    );
                                  }
                                },
                                title: `${r.id}: ${st.label}${res.inherited ? " (Heredado del Padre - clic para abrir)" : ""}${res.coverageAlert ? " [SIN COBERTURA]" : ""}`,
                                "aria-label": `${r.id} ${r.name}: ${st.label}${res.inherited ? " (Heredado del Padre)" : ""}${res.coverageAlert ? " [SIN COBERTURA]" : ""}`,
                                className: `w-7 h-7 rounded-control font-bold border motion-safe:transition ${res.coverageAlert ? "bg-amber-200 text-amber-950 border-amber-500" : st.cellClass} ${res.inherited ? "border-dashed opacity-85" : ""}`,
                              },
                              res.coverageAlert ? "\u26A0" : st.symbol,
                            ),
                          );
                        }),
                      ),
                    ),
                  ),
                ),
              ),
        ),
      activeTab === "oficios" &&
        (() => {
          const targetMaster =
            mastersComputed.find((m) => m.id === oficioTargetId) ||
            mastersComputed[0];
          const text = buildOficioText(targetMaster);
          return React.createElement(
            "section",
            {
              id: "panel-oficios",
              role: "tabpanel",
              "aria-labelledby": "tab-oficios",
              className: "grid grid-cols-1 lg:grid-cols-3 gap-5",
            },
            React.createElement(
              "div",
              {
                className:
                  "bg-white rounded-surface border border-slate-200 p-4 space-y-3 h-fit",
              },
              React.createElement(
                "h2",
                { className: "text-sm font-bold text-[#0f172a]" },
                "Generador de Oficios Oficiales",
              ),
              React.createElement(
                "p",
                { className: "text-xs text-slate-500" },
                "Si seleccionas un Expediente Padre (Tipo B o C), se genera autom\xE1ticamente un ",
                React.createElement("strong", null, "Oficio Consolidado"),
                " con Secci\xF3n I (Transversales) y Secci\xF3n II (Desglose por fecha).",
              ),
              React.createElement(
                "select",
                {
                  "aria-label": "Expediente maestro para el oficio",
                  value:
                    (targetMaster == null ? void 0 : targetMaster.id) || "",
                  onChange: (e) =>
                    setOficioTargetId((e.target as HTMLInputElement).value),
                  className:
                    "w-full px-3 py-2 text-xs border border-slate-200 rounded-control bg-white",
                },
                mastersComputed.map((m) =>
                  React.createElement(
                    "option",
                    { key: m.id, value: m.id },
                    "[",
                    EXPEDIENTE_TYPES[m.tipo].short,
                    "] ",
                    m.nombre,
                  ),
                ),
              ),
              targetMaster &&
                React.createElement(
                  "button",
                  {
                    onClick: () =>
                      setDrawerTarget({
                        masterId: targetMaster.id,
                        childId: null,
                      }),
                    className:
                      "w-full py-2 rounded-control text-xs font-bold bg-[#1e3a8a] text-white hover:bg-blue-800",
                  },
                  "Abrir Expediente en Drawer",
                ),
            ),
            targetMaster
              ? React.createElement(
                  "div",
                  {
                    className:
                      "lg:col-span-2 bg-white rounded-surface border border-slate-200 shadow-surface overflow-hidden",
                  },
                  React.createElement(
                    "div",
                    {
                      className:
                        "bg-[#0f172a] text-white px-5 py-3 flex items-center justify-between flex-wrap gap-2",
                    },
                    React.createElement(
                      "span",
                      { className: "text-sm font-bold" },
                      "Borrador Oficial \u2014 Secretar\xEDa del Interior",
                    ),
                    React.createElement(
                      "div",
                      { className: "flex gap-2" },
                      React.createElement(
                        "button",
                        {
                          onClick: () => {
                            let _a;
                            (_a = navigator.clipboard) == null
                              ? void 0
                              : _a.writeText(text);
                            showToast("Oficio copiado al portapapeles.");
                          },
                          className:
                            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold bg-white/15 hover:bg-white/25",
                        },
                        React.createElement(Copy, { className: "w-3.5 h-3.5" }),
                        " Copiar",
                      ),
                      React.createElement(
                        "button",
                        {
                          onClick: () => window.print(),
                          className:
                            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold bg-emerald-700 hover:bg-emerald-800",
                        },
                        React.createElement(Printer, {
                          className: "w-3.5 h-3.5",
                        }),
                        " Imprimir / PDF",
                      ),
                    ),
                  ),
                  React.createElement(
                    "div",
                    { className: "p-5" },
                    React.createElement(
                      "pre",
                      {
                        className:
                          "whitespace-pre-wrap font-mono tabular-nums text-xs bg-slate-50 border border-slate-200 rounded-surface p-5 text-slate-800 leading-relaxed",
                      },
                      text,
                    ),
                  ),
                )
              : renderEmptyState(
                  "No hay expedientes disponibles para generar un oficio.",
                  "Probá restaurar la base o crear un expediente.",
                ),
          );
        })(),
      activeTab === "admin" &&
        React.createElement(
          "section",
          {
            id: "panel-admin",
            role: "tabpanel",
            "aria-labelledby": "tab-admin",
            className: "space-y-4",
          },
          React.createElement(
            "div",
            {
              role: "tablist",
              "aria-label": "Secciones de administración",
              className:
                "flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3",
            },
            React.createElement(
              "button",
              {
                type: "button",
                role: "tab",
                id: "admin-tab-eventos",
                "aria-selected": adminSubTab === "eventos",
                "aria-controls": "admin-panel-eventos",
                tabIndex: adminSubTab === "eventos" ? 0 : -1,
                onClick: () => setAdminSubTab("eventos"),
                onKeyDown: (e) =>
                  handleTabKeyboard(
                    e,
                    ADMIN_TAB_OPTIONS,
                    adminSubTab,
                    setAdminSubTab,
                  ),
                className: `px-4 py-2 rounded-control text-xs font-bold ${adminSubTab === "eventos" ? "bg-[#0f172a] text-white" : "bg-white border border-slate-200"}`,
              },
              "Expedientes Maestros (",
              masters.length,
              ")",
            ),
            React.createElement(
              "button",
              {
                type: "button",
                role: "tab",
                id: "admin-tab-catalogo",
                "aria-selected": adminSubTab === "catalogo",
                "aria-controls": "admin-panel-catalogo",
                tabIndex: adminSubTab === "catalogo" ? 0 : -1,
                onClick: () => setAdminSubTab("catalogo"),
                onKeyDown: (e) =>
                  handleTabKeyboard(
                    e,
                    ADMIN_TAB_OPTIONS,
                    adminSubTab,
                    setAdminSubTab,
                  ),
                className: `px-4 py-2 rounded-control text-xs font-bold ${adminSubTab === "catalogo" ? "bg-[#0f172a] text-white" : "bg-white border border-slate-200"}`,
              },
              "Cat\xE1logo Global de Requisitos (",
              catalog.length,
              ")",
            ),
          ),
          adminSubTab === "eventos" &&
            React.createElement(
              "div",
              {
                role: "tabpanel",
                id: "admin-panel-eventos",
                "aria-labelledby": "admin-tab-eventos",
                className:
                  "bg-white rounded-surface border border-slate-200 p-4 space-y-3",
              },
              React.createElement(
                "div",
                {
                  className:
                    "flex flex-wrap items-center justify-between gap-2",
                },
                React.createElement("input", {
                  type: "text",
                  "aria-label": "Buscar expediente maestro",
                  value: adminSearch,
                  onChange: (e) =>
                    setAdminSearch((e.target as HTMLInputElement).value),
                  placeholder: "Buscar maestro...",
                  className:
                    "px-3 py-2 text-xs border border-slate-200 rounded-control w-64",
                }),
                React.createElement(
                  "button",
                  {
                    onClick: () =>
                      setCrudModal({
                        mode: "create",
                        data: {
                          tipo: "unico",
                          nombre: "",
                          escenario: "",
                          startDate: "2027-01-02",
                          endDate: "2027-01-02",
                          horario: "2:00 p.m. - 10:00 p.m.",
                          perfil: "espectaculo_masivo",
                        },
                      }),
                    className:
                      "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-control text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-800",
                  },
                  React.createElement(Plus, { className: "w-4 h-4" }),
                  " Nuevo Expediente Maestro",
                ),
              ),
              React.createElement(
                "div",
                {
                  tabIndex: 0,
                  "aria-label": "Listado de expedientes maestros",
                  className: "overflow-x-auto max-h-[55vh]",
                },
                React.createElement(
                  "table",
                  { className: "w-full text-left text-xs" },
                  React.createElement(
                    "thead",
                    {
                      className:
                        "bg-slate-50 uppercase text-slate-600 border-y border-slate-200 sticky top-0",
                    },
                    React.createElement(
                      "tr",
                      null,
                      React.createElement(
                        "th",
                        { className: "py-2 px-3" },
                        "Tipo",
                      ),
                      React.createElement(
                        "th",
                        { className: "py-2 px-3" },
                        "Nombre",
                      ),
                      React.createElement(
                        "th",
                        { className: "py-2 px-3" },
                        "Fechas",
                      ),
                      React.createElement(
                        "th",
                        { className: "py-2 px-3" },
                        "Escenario",
                      ),
                      React.createElement(
                        "th",
                        { className: "py-2 px-3 text-right" },
                        "Acciones",
                      ),
                    ),
                  ),
                  React.createElement(
                    "tbody",
                    { className: "divide-y divide-slate-100" },
                    adminFilteredMasters.length === 0
                      ? React.createElement(
                          "tr",
                          null,
                          React.createElement(
                            "td",
                            { colSpan: 5, className: "p-4" },
                            renderEmptyState(
                              "No hay eventos que coincidan con la búsqueda.",
                              "Probá con otro término de búsqueda.",
                            ),
                          ),
                        )
                      : adminFilteredMasters.map((m) =>
                          React.createElement(
                            "tr",
                            { key: m.id, className: "hover:bg-slate-50" },
                            React.createElement(
                              "td",
                              { className: "py-2 px-3" },
                              React.createElement(
                                "span",
                                {
                                  className: `text-xs font-bold px-2 py-0.5 rounded-control border ${EXPEDIENTE_TYPES[m.tipo].badge}`,
                                },
                                EXPEDIENTE_TYPES[m.tipo].short,
                              ),
                            ),
                            React.createElement(
                              "td",
                              {
                                className:
                                  "py-2 px-3 font-semibold text-[#0f172a]",
                              },
                              m.nombre,
                            ),
                            React.createElement(
                              "td",
                              {
                                className:
                                  "py-2 px-3 font-mono tabular-nums text-slate-600",
                              },
                              m.startDate === m.endDate
                                ? m.startDate
                                : `${m.startDate} \u2192 ${m.endDate}`,
                            ),
                            React.createElement(
                              "td",
                              { className: "py-2 px-3 text-slate-600" },
                              m.escenario,
                            ),
                            React.createElement(
                              "td",
                              { className: "py-2 px-3 text-right space-x-1" },
                              React.createElement(
                                "button",
                                {
                                  type: "button",
                                  "aria-label": `Eliminar expediente ${m.nombre}`,
                                  onClick: () => setDeleteConfirm(m.id),
                                  className:
                                    "p-1.5 rounded-control bg-rose-50 hover:bg-rose-100 text-rose-700",
                                },
                                React.createElement(Trash2, {
                                  className: "w-3.5 h-3.5",
                                }),
                              ),
                            ),
                          ),
                        ),
                  ),
                ),
              ),
            ),
          adminSubTab === "catalogo" &&
            React.createElement(
              "div",
              {
                role: "tabpanel",
                id: "admin-panel-catalogo",
                "aria-labelledby": "admin-tab-catalogo",
                className:
                  "bg-white rounded-surface border border-slate-200 p-4 space-y-4",
              },
              React.createElement(
                "div",
                {
                  className:
                    "grid grid-cols-1 md:grid-cols-5 gap-2 bg-slate-50 p-3 rounded-control border border-slate-200 text-xs",
                },
                React.createElement("input", {
                  type: "text",
                  "aria-label": "Nombre del nuevo requisito",
                  value: newReqForm.name,
                  onChange: (e) =>
                    setNewReqForm({
                      ...{ ...{}, ...newReqForm },
                      ...{ name: (e.target as HTMLInputElement).value },
                    }),
                  placeholder: "Nombre del nuevo requisito...",
                  className:
                    "md:col-span-2 px-2.5 py-1.5 border rounded-control bg-white",
                }),
                React.createElement("input", {
                  type: "text",
                  "aria-label": "Entidad emisora del requisito",
                  value: newReqForm.entity,
                  onChange: (e) =>
                    setNewReqForm({
                      ...{ ...{}, ...newReqForm },
                      ...{ entity: (e.target as HTMLInputElement).value },
                    }),
                  placeholder: "Entidad emisora",
                  className: "px-2.5 py-1.5 border rounded-control bg-white",
                }),
                React.createElement(
                  "select",
                  {
                    "aria-label": "Alcance del nuevo requisito",
                    value: newReqForm.scope,
                    onChange: (e) =>
                      setNewReqForm({
                        ...{ ...{}, ...newReqForm },
                        ...{
                          scope: (e.target as HTMLInputElement).value as Scope,
                        },
                      }),
                    className: "px-2.5 py-1.5 border rounded-control bg-white",
                  },
                  React.createElement(
                    "option",
                    { value: "padre" },
                    "Alcance: Padre",
                  ),
                  React.createElement(
                    "option",
                    { value: "hijo" },
                    "Alcance: Hijo",
                  ),
                  React.createElement(
                    "option",
                    { value: "hibrido" },
                    "Alcance: H\xEDbrido",
                  ),
                ),
                React.createElement(
                  "button",
                  {
                    onClick: () => {
                      if (!newReqForm.name.trim()) return;
                      const id = `R${String(catalog.length + 1).padStart(2, "0")}`;
                      setCatalog((prev) => [
                        ...prev,
                        {
                          id,
                          num: prev.length + 1,
                          shortName: newReqForm.shortName || id,
                          name: newReqForm.name.trim(),
                          entity: newReqForm.entity.trim() || "Entidad",
                          critical: newReqForm.critical,
                          scope: newReqForm.scope,
                          itinerantScope: "hijo",
                          activo: true,
                          perfilesDefault: [],
                        },
                      ]);
                      setNewReqForm({
                        name: "",
                        shortName: "",
                        entity: "",
                        critical: false,
                        scope: "padre",
                        itinerantScope: "hijo",
                      });
                      showToast(`Requisito ${id} creado.`);
                    },
                    className:
                      "px-3 py-1.5 rounded-control bg-[#0f172a] text-white font-bold",
                  },
                  "+ Agregar",
                ),
              ),
              React.createElement(
                "div",
                {
                  role: "region",
                  "aria-label": "Catálogo global de requisitos",
                  className: "space-y-2",
                },
                catalog.length === 0
                  ? renderEmptyState(
                      "El catálogo de requisitos está vacío.",
                      "Agregá un requisito con el formulario superior.",
                    )
                  : catalog.map((r) =>
                      React.createElement(
                        "div",
                        {
                          key: r.id,
                          className:
                            "border border-slate-200 rounded-control p-3 flex flex-wrap items-center justify-between gap-2 text-xs",
                        },
                        React.createElement(
                          "div",
                          {
                            className:
                              "flex items-center gap-2 flex-1 min-w-[240px]",
                          },
                          React.createElement(
                            "span",
                            {
                              className:
                                "font-mono tabular-nums font-bold px-2 py-0.5 rounded-control bg-[#0f172a] text-white",
                            },
                            r.id,
                          ),
                          React.createElement(
                            "span",
                            { className: "font-semibold text-slate-800" },
                            r.name,
                          ),
                        ),
                        React.createElement(
                          "div",
                          { className: "flex items-center gap-2" },
                          React.createElement(
                            "span",
                            {
                              className:
                                "px-2 py-0.5 rounded-control bg-indigo-50 text-indigo-800 font-semibold",
                            },
                            "Marco: ",
                            r.scope,
                          ),
                          React.createElement(
                            "span",
                            {
                              className:
                                "px-2 py-0.5 rounded-control bg-amber-50 text-amber-800 font-semibold",
                            },
                            "Itin: ",
                            r.itinerantScope,
                          ),
                          React.createElement(
                            "button",
                            {
                              onClick: () =>
                                setCatalog((prev) =>
                                  prev.map((x) =>
                                    x.id === r.id
                                      ? {
                                          ...{ ...{}, ...x },
                                          ...{ critical: !x.critical },
                                        }
                                      : x,
                                  ),
                                ),
                              className: `px-2 py-0.5 rounded-full font-bold border ${r.critical ? "bg-rose-100 text-rose-700 border-rose-300" : "bg-slate-100 text-slate-600 border-slate-200"}`,
                            },
                            r.critical ? "BLOQUEANTE" : "Est\xE1ndar",
                          ),
                        ),
                      ),
                    ),
              ),
              React.createElement(
                "div",
                {
                  className:
                    "flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200",
                },
                isDirty &&
                  React.createElement(
                    "span",
                    { className: "text-xs font-semibold text-amber-700" },
                    "Cambios sin guardar",
                  ),
                React.createElement(
                  "button",
                  {
                    type: "button",
                    onClick: () => submitSave(),
                    disabled: saveStatus === "saving" || !isDirty,
                    className: `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-bold border motion-safe:transition ${isDirty && saveStatus !== "saving" ? "bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-600" : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"}`,
                  },
                  React.createElement(Save, { className: "w-3.5 h-3.5" }),
                  saveStatus === "saving" ? "Guardando…" : "Guardar cambios",
                ),
              ),
            ),
        ),
    ),
    activeDrawerMaster &&
      (() => {
        const isEditingChild = Boolean(activeDrawerChild);
        const target = activeDrawerChild || activeDrawerMaster;
        const parentForTarget = isEditingChild ? activeDrawerMaster : null;
        const isParentType =
          activeDrawerMaster.tipo === "marco_funciones" ||
          activeDrawerMaster.tipo === "itinerante";
        return React.createElement(
          "div",
          {
            onClick: (e) => {
              if (e.target === e.currentTarget) closeDrawer(true);
            },
            className:
              "fixed inset-0 z-40 flex justify-end bg-slate-900/55 backdrop-blur-[1px]",
          },
          React.createElement(
            "div",
            {
              ref: drawerDialogRef,
              role: "dialog",
              "aria-modal": "true",
              "aria-labelledby": "drawer-title",
              tabIndex: -1,
              className:
                "w-full max-w-3xl bg-white h-full shadow-overlay flex flex-col overflow-hidden",
            },
            React.createElement(
              "div",
              {
                className:
                  "bg-[#0f172a] text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0",
              },
              React.createElement(
                "div",
                null,
                React.createElement(
                  "div",
                  {
                    className:
                      "flex items-center gap-2 text-xs text-emerald-300 font-semibold",
                  },
                  React.createElement(
                    "span",
                    null,
                    EXPEDIENTE_TYPES[activeDrawerMaster.tipo].short,
                  ),
                  React.createElement("span", null, "\xB7"),
                  React.createElement(
                    "span",
                    null,
                    isEditingChild
                      ? activeDrawerChild!.fecha
                      : `${activeDrawerMaster.startDate} ${activeDrawerMaster.endDate !== activeDrawerMaster.startDate ? `al ${activeDrawerMaster.endDate}` : ""}`,
                  ),
                ),
                React.createElement(
                  "h2",
                  {
                    id: "drawer-title",
                    className: "text-base font-bold leading-snug mt-0.5",
                  },
                  target.nombre,
                ),
                React.createElement(
                  "p",
                  { className: "text-xs text-slate-300" },
                  target.escenario,
                  " \xB7 ",
                  target.horario,
                ),
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  "aria-label": "Cerrar detalle del expediente",
                  onClick: () => closeDrawer(true),
                  className: "p-1.5 rounded-control hover:bg-white/10",
                },
                React.createElement(X, { className: "w-5 h-5" }),
              ),
            ),
            isParentType &&
              React.createElement(
                "div",
                {
                  className:
                    "bg-indigo-50 border-b border-indigo-200 px-5 py-2 flex items-center justify-between gap-2 text-xs",
                },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2" },
                  React.createElement(
                    "button",
                    {
                      onClick: () =>
                        setDrawerTarget({
                          masterId: activeDrawerMaster.id,
                          childId: null,
                        }),
                      className: `px-3 py-1 rounded-control font-bold tabular-nums ${!isEditingChild ? "bg-[#1e3a8a] text-white" : "bg-white text-indigo-800 border border-indigo-200"}`,
                    },
                    "Marco Padre (",
                    activeDrawerMaster.metrics.porcentaje,
                    "%)",
                  ),
                  isEditingChild &&
                    React.createElement(
                      "span",
                      {
                        className:
                          "px-3 py-1 rounded-control font-bold bg-emerald-700 text-white",
                      },
                      "Funci\xF3n Hija: ",
                      activeDrawerChild!.fecha,
                    ),
                ),
                !isEditingChild &&
                  activeDrawerMaster.hijos.length > 0 &&
                  React.createElement(
                    "select",
                    {
                      "aria-label": "Ir a una función hija",
                      value: "",
                      onChange: (e) => {
                        if ((e.target as HTMLInputElement).value)
                          setDrawerTarget({
                            masterId: activeDrawerMaster.id,
                            childId: (e.target as HTMLInputElement).value,
                          });
                      },
                      className:
                        "px-2 py-1 rounded-control border border-indigo-200 bg-white text-indigo-900 font-semibold",
                    },
                    React.createElement(
                      "option",
                      { value: "" },
                      "Ir a Funci\xF3n Hija (",
                      activeDrawerMaster.hijos.length,
                      ")...",
                    ),
                    activeDrawerMaster.hijos.map((h) =>
                      React.createElement(
                        "option",
                        { key: h.id, value: h.id },
                        h.fecha,
                        " \xB7 ",
                        h.nombre,
                      ),
                    ),
                  ),
              ),
            React.createElement(
              "div",
              {
                tabIndex: 0,
                "aria-label": "Detalle del expediente",
                className: "flex-1 overflow-y-auto p-5 space-y-5 bg-[#f8fafc]",
              },
              React.createElement(
                "div",
                {
                  className:
                    "bg-white rounded-surface border border-slate-200 p-4 space-y-3",
                },
                React.createElement(
                  "h3",
                  {
                    className:
                      "text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5",
                  },
                  React.createElement(SlidersVertical, {
                    className: "w-4 h-4 text-[#1e3a8a]",
                  }),
                  " Metadatos del Expediente",
                ),
                React.createElement(
                  "div",
                  {
                    className:
                      "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs",
                  },
                  React.createElement(
                    "div",
                    null,
                    React.createElement(
                      "label",
                      {
                        className: "block font-semibold text-slate-500 mb-0.5",
                      },
                      "Radicado GED",
                    ),
                    React.createElement("input", {
                      type: "text",
                      "aria-label": "Radicado GED",
                      value: target.metadatos.radicadoGed,
                      onChange: (e) =>
                        handleMetaChange(
                          activeDrawerMaster.id,
                          (activeDrawerChild == null
                            ? void 0
                            : activeDrawerChild.id) || null,
                          "radicadoGed",
                          (e.target as HTMLInputElement).value,
                        ),
                      className:
                        "w-full px-2.5 py-1.5 border border-slate-200 rounded-control",
                    }),
                  ),
                  React.createElement(
                    "div",
                    null,
                    React.createElement(
                      "label",
                      {
                        className: "block font-semibold text-slate-500 mb-0.5",
                      },
                      "Oficio Respuesta",
                    ),
                    React.createElement("input", {
                      type: "text",
                      "aria-label": "Oficio de respuesta",
                      value: target.metadatos.oficioRespuesta,
                      onChange: (e) =>
                        handleMetaChange(
                          activeDrawerMaster.id,
                          (activeDrawerChild == null
                            ? void 0
                            : activeDrawerChild.id) || null,
                          "oficioRespuesta",
                          (e.target as HTMLInputElement).value,
                        ),
                      className:
                        "w-full px-2.5 py-1.5 border border-slate-200 rounded-control",
                    }),
                  ),
                  React.createElement(
                    "div",
                    null,
                    React.createElement(
                      "label",
                      {
                        className: "block font-semibold text-slate-500 mb-0.5",
                      },
                      "Productor / Organizador",
                    ),
                    React.createElement("input", {
                      type: "text",
                      "aria-label": "Productor u organizador",
                      value: target.metadatos.productor,
                      onChange: (e) =>
                        handleMetaChange(
                          activeDrawerMaster.id,
                          (activeDrawerChild == null
                            ? void 0
                            : activeDrawerChild.id) || null,
                          "productor",
                          (e.target as HTMLInputElement).value,
                        ),
                      className:
                        "w-full px-2.5 py-1.5 border border-slate-200 rounded-control",
                    }),
                  ),
                  React.createElement(
                    "div",
                    null,
                    React.createElement(
                      "label",
                      {
                        className: "block font-semibold text-slate-500 mb-0.5",
                      },
                      "Representante Legal",
                    ),
                    React.createElement("input", {
                      type: "text",
                      "aria-label": "Representante legal",
                      value: target.metadatos.repLegal,
                      onChange: (e) =>
                        handleMetaChange(
                          activeDrawerMaster.id,
                          (activeDrawerChild == null
                            ? void 0
                            : activeDrawerChild.id) || null,
                          "repLegal",
                          (e.target as HTMLInputElement).value,
                        ),
                      className:
                        "w-full px-2.5 py-1.5 border border-slate-200 rounded-control",
                    }),
                  ),
                  React.createElement(
                    "div",
                    null,
                    React.createElement(
                      "label",
                      {
                        className: "block font-semibold text-slate-500 mb-0.5",
                      },
                      "P\xF3liza RCE (SMMLV)",
                    ),
                    React.createElement("input", {
                      type: "text",
                      "aria-label": "Póliza RCE (SMMLV)",
                      value: target.metadatos.polizaSmmlv,
                      onChange: (e) =>
                        handleMetaChange(
                          activeDrawerMaster.id,
                          (activeDrawerChild == null
                            ? void 0
                            : activeDrawerChild.id) || null,
                          "polizaSmmlv",
                          (e.target as HTMLInputElement).value,
                        ),
                      placeholder: "Ej. 250",
                      className:
                        "w-full px-2.5 py-1.5 border border-slate-200 rounded-control",
                    }),
                  ),
                  React.createElement(
                    "div",
                    null,
                    React.createElement(
                      "label",
                      {
                        className: "block font-semibold text-slate-500 mb-0.5",
                      },
                      "Tipo de Acceso",
                    ),
                    React.createElement(
                      "select",
                      {
                        "aria-label": "Tipo de acceso",
                        value: target.metadatos.acceso,
                        onChange: (e) =>
                          handleMetaChange(
                            activeDrawerMaster.id,
                            (activeDrawerChild == null
                              ? void 0
                              : activeDrawerChild.id) || null,
                            "acceso",
                            (e.target as HTMLInputElement).value,
                          ),
                        className:
                          "w-full px-2.5 py-1.5 border border-slate-200 rounded-control bg-white",
                      },
                      React.createElement(
                        "option",
                        { value: "Gratuito" },
                        "Gratuito",
                      ),
                      React.createElement(
                        "option",
                        { value: "Con boleter\xEDa" },
                        "Con boleter\xEDa",
                      ),
                    ),
                  ),
                ),
              ),
              React.createElement(
                "div",
                {
                  className:
                    "bg-white rounded-surface border border-slate-200 p-4 space-y-3",
                },
                React.createElement(
                  "div",
                  {
                    className:
                      "flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-2",
                  },
                  React.createElement(
                    "h3",
                    { className: "text-sm font-bold text-[#0f172a]" },
                    "Checklist de Requisitos",
                  ),
                  React.createElement(
                    "div",
                    {
                      className:
                        "flex gap-1 bg-slate-100 p-0.5 rounded-control text-xs",
                    },
                    ["todos", "aplicables", "faltantes"].map((m) =>
                      React.createElement(
                        "button",
                        {
                          key: m,
                          onClick: () => setReqFilterMode(m),
                          className: `px-2.5 py-1 rounded-control font-semibold capitalize ${reqFilterMode === m ? "bg-white text-[#0f172a] shadow-surface" : "text-slate-600"}`,
                        },
                        m,
                      ),
                    ),
                  ),
                ),
                React.createElement(
                  "div",
                  { className: "space-y-2.5" },
                  activeCatalog
                    .filter((r) => {
                      if (
                        !isEditingChild &&
                        isParentType &&
                        !isReqInheritedByChild(r, activeDrawerMaster.tipo)
                      ) {
                        return false;
                      }
                      const res = resolveReqState(target, r, parentForTarget);
                      if (reqFilterMode === "aplicables")
                        return res.estado !== "na";
                      if (reqFilterMode === "faltantes")
                        return (
                          (res.estado !== "na" && res.estado !== "aprobado") ||
                          res.coverageAlert
                        );
                      return true;
                    })
                    .map((r) => {
                      let _a;
                      const res = resolveReqState(target, r, parentForTarget);
                      const parentRaw =
                        ((_a =
                          parentForTarget == null
                            ? void 0
                            : parentForTarget.requisitos) == null
                          ? void 0
                          : _a[r.id]) || {};
                      const canOverride =
                        isEditingChild &&
                        isReqInheritedByChild(r, activeDrawerMaster.tipo);
                      const showVigenciaInputs =
                        !isEditingChild &&
                        (activeDrawerMaster.tipo === "continuo" ||
                          isParentType);
                      const expanded = expandedReqId === r.id;
                      return React.createElement(
                        "div",
                        {
                          key: r.id,
                          className: `rounded-control border p-3 space-y-2 ${res.coverageAlert ? "bg-amber-50/70 border-amber-400" : res.inherited ? "bg-indigo-50/30 border-indigo-200 border-dashed" : res.estado === "na" ? "bg-slate-50 border-slate-200 opacity-70" : "bg-white border-slate-200"}`,
                        },
                        React.createElement(
                          "div",
                          {
                            className: "flex items-start justify-between gap-2",
                          },
                          React.createElement(
                            "div",
                            { className: "text-xs leading-snug" },
                            React.createElement(
                              "span",
                              {
                                className:
                                  "font-mono tabular-nums font-bold text-[#0f172a] mr-1.5",
                              },
                              r.id,
                            ),
                            r.critical &&
                              React.createElement(
                                "span",
                                {
                                  className:
                                    "text-xs font-bold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded-control mr-1.5",
                                },
                                "BLOQUEANTE",
                              ),
                            res.inherited &&
                              React.createElement(
                                "span",
                                {
                                  className:
                                    "inline-flex items-center gap-1 text-xs font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded-control mr-1.5",
                                },
                                React.createElement(Link2, {
                                  className: "w-3 h-3",
                                }),
                                " Heredado del Padre",
                              ),
                            res.override &&
                              React.createElement(
                                "span",
                                {
                                  className:
                                    "inline-flex items-center gap-1 text-xs font-bold bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded-control mr-1.5",
                                },
                                React.createElement(Unlink, {
                                  className: "w-3 h-3",
                                }),
                                " Desacoplado",
                              ),
                            React.createElement(
                              "span",
                              { className: "font-semibold text-slate-800" },
                              r.name,
                            ),
                            res.coverageAlert &&
                              React.createElement(
                                "div",
                                {
                                  className:
                                    "mt-1 text-xs font-bold text-rose-700 flex items-center gap-1",
                                },
                                React.createElement(TriangleAlert, {
                                  className: "w-3.5 h-3.5",
                                }),
                                "Sin cobertura para esta fecha (Vigencia registrada: ",
                                res.validFrom || "?",
                                " a ",
                                res.validTo || "?",
                                ")",
                              ),
                          ),
                          React.createElement(
                            "div",
                            { className: "flex items-center gap-2 shrink-0" },
                            canOverride &&
                              React.createElement(
                                "button",
                                {
                                  onClick: () =>
                                    handleToggleOverride(
                                      activeDrawerMaster.id,
                                      activeDrawerChild!.id,
                                      r.id,
                                      parentRaw,
                                      !res.override,
                                    ),
                                  className:
                                    "text-xs font-bold px-2 py-1 rounded-control border border-indigo-300 bg-white text-indigo-800 hover:bg-indigo-50",
                                },
                                res.override
                                  ? "Volver a heredar"
                                  : "Desacoplar",
                              ),
                            !res.inherited &&
                              React.createElement(
                                "button",
                                {
                                  onClick: () =>
                                    setExpandedReqId(expanded ? null : r.id),
                                  className:
                                    "text-xs font-semibold text-[#1e3a8a] hover:underline",
                                },
                                showVigenciaInputs ? "Vigencia/Nota" : "Nota",
                              ),
                          ),
                        ),
                        React.createElement(
                          "div",
                          { className: "flex flex-wrap gap-1" },
                          Object.values(ESTADOS).map((st) =>
                            React.createElement(
                              "button",
                              {
                                key: st.key,
                                disabled: res.inherited,
                                onClick: () =>
                                  handleReqChange(
                                    activeDrawerMaster.id,
                                    (activeDrawerChild == null
                                      ? void 0
                                      : activeDrawerChild.id) || null,
                                    r.id,
                                    { estado: st.key },
                                  ),
                                className: `px-2 py-1 rounded-control text-xs font-semibold border motion-safe:transition ${res.estado === st.key ? st.activeBtn : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"} ${res.inherited ? "cursor-not-allowed opacity-80" : ""}`,
                              },
                              st.short,
                            ),
                          ),
                        ),
                        expanded &&
                          !res.inherited &&
                          React.createElement(
                            "div",
                            {
                              className:
                                "pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-control",
                            },
                            showVigenciaInputs &&
                              React.createElement(
                                React.Fragment,
                                null,
                                React.createElement(
                                  "div",
                                  null,
                                  React.createElement(
                                    "label",
                                    {
                                      className:
                                        "block text-xs font-bold text-slate-500 mb-0.5",
                                    },
                                    "Vigencia Desde (Cobertura)",
                                  ),
                                  React.createElement("input", {
                                    type: "date",
                                    "aria-label": `${r.id}: vigencia desde`,
                                    value: res.validFrom || "",
                                    onChange: (e) =>
                                      handleReqChange(
                                        activeDrawerMaster.id,
                                        null,
                                        r.id,
                                        {
                                          validFrom: (
                                            e.target as HTMLInputElement
                                          ).value,
                                        },
                                      ),
                                    className:
                                      "w-full px-2 py-1 border rounded-control bg-white",
                                  }),
                                ),
                                React.createElement(
                                  "div",
                                  null,
                                  React.createElement(
                                    "label",
                                    {
                                      className:
                                        "block text-xs font-bold text-slate-500 mb-0.5",
                                    },
                                    "Vigencia Hasta (Cobertura)",
                                  ),
                                  React.createElement("input", {
                                    type: "date",
                                    "aria-label": `${r.id}: vigencia hasta`,
                                    value: res.validTo || "",
                                    onChange: (e) =>
                                      handleReqChange(
                                        activeDrawerMaster.id,
                                        null,
                                        r.id,
                                        {
                                          validTo: (
                                            e.target as HTMLInputElement
                                          ).value,
                                        },
                                      ),
                                    className:
                                      "w-full px-2 py-1 border rounded-control bg-white",
                                  }),
                                ),
                              ),
                            React.createElement(
                              "div",
                              { className: "sm:col-span-2" },
                              React.createElement(
                                "label",
                                {
                                  className:
                                    "block text-xs font-bold text-slate-500 mb-0.5",
                                },
                                "Nota / N\xB0 Certificado / Observaci\xF3n",
                              ),
                              React.createElement("input", {
                                type: "text",
                                "aria-label": `${r.id}: nota o certificado`,
                                value: res.nota || "",
                                onChange: (e) =>
                                  handleReqChange(
                                    activeDrawerMaster.id,
                                    (activeDrawerChild == null
                                      ? void 0
                                      : activeDrawerChild.id) || null,
                                    r.id,
                                    {
                                      nota: (e.target as HTMLInputElement)
                                        .value,
                                    },
                                  ),
                                className:
                                  "w-full px-2 py-1 border rounded-control bg-white",
                              }),
                            ),
                          ),
                      );
                    }),
                ),
                React.createElement(
                  "div",
                  { className: "pt-3 border-t border-slate-200 space-y-2" },
                  React.createElement(
                    "h4",
                    { className: "text-xs font-bold uppercase text-slate-600" },
                    "Requisitos Ad-Hoc",
                  ),
                  React.createElement(
                    "div",
                    { className: "flex gap-2" },
                    React.createElement("input", {
                      type: "text",
                      "aria-label": "Nuevo requisito ad-hoc",
                      value: newAdhocText,
                      onChange: (e) =>
                        setNewAdhocText((e.target as HTMLInputElement).value),
                      placeholder: "Agregar requisito puntual...",
                      className:
                        "flex-1 px-2.5 py-1.5 text-xs border rounded-control",
                    }),
                    React.createElement(
                      "label",
                      {
                        className:
                          "inline-flex items-center gap-1 text-xs font-bold text-rose-700",
                      },
                      React.createElement("input", {
                        type: "checkbox",
                        checked: newAdhocCrit,
                        onChange: (e) =>
                          setNewAdhocCrit(
                            (e.target as HTMLInputElement).checked,
                          ),
                      }),
                      "Bloq.",
                    ),
                    React.createElement(
                      "button",
                      {
                        onClick: () =>
                          handleAddAdhoc(
                            activeDrawerMaster.id,
                            (activeDrawerChild == null
                              ? void 0
                              : activeDrawerChild.id) || null,
                          ),
                        className:
                          "px-3 py-1.5 rounded-control text-xs font-bold bg-[#0f172a] text-white",
                      },
                      "+ Agregar",
                    ),
                  ),
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                className:
                  "shrink-0 border-t border-slate-200 bg-white px-5 py-3 flex flex-wrap items-center justify-end gap-2",
              },
              isDirty &&
                React.createElement(
                  "span",
                  { className: "text-xs font-semibold text-amber-700" },
                  "Cambios sin guardar",
                ),
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: () => submitSave(),
                  disabled: saveStatus === "saving" || !isDirty,
                  className: `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-bold border motion-safe:transition ${isDirty && saveStatus !== "saving" ? "bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-600" : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"}`,
                },
                React.createElement(Save, { className: "w-3.5 h-3.5" }),
                saveStatus === "saving" ? "Guardando…" : "Guardar cambios",
              ),
            ),
          ),
        );
      })(),
    decretoModalOpen &&
      React.createElement(
        "div",
        {
          onClick: (e) => {
            if (e.target === e.currentTarget) closeDecretoModal(true);
          },
          className:
            "fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4",
        },
        React.createElement(
          "div",
          {
            ref: decretoDialogRef,
            role: "dialog",
            "aria-modal": "true",
            "aria-labelledby": "decreto-modal-title",
            tabIndex: -1,
            className:
              "bg-white rounded-surface shadow-overlay max-w-md w-full p-5 space-y-4",
          },
          React.createElement(
            "div",
            { className: "flex items-center justify-between" },
            React.createElement(
              "h3",
              {
                id: "decreto-modal-title",
                className:
                  "text-sm font-bold text-[#0f172a] flex items-center gap-2",
              },
              React.createElement(ScrollText, {
                className: "w-4 h-4 text-[#1e3a8a]",
              }),
              " Decreto Municipal de Horarios Extendidos",
            ),
            React.createElement(
              "button",
              {
                type: "button",
                "aria-label": "Cerrar modal del decreto",
                onClick: () => closeDecretoModal(true),
              },
              React.createElement(X, { className: "w-4 h-4" }),
            ),
          ),
          React.createElement(
            "div",
            { className: "space-y-3 text-xs" },
            React.createElement(
              "div",
              null,
              React.createElement(
                "label",
                { className: "block font-semibold text-slate-600 mb-1" },
                "Estado del Decreto",
              ),
              React.createElement(
                "select",
                {
                  "aria-label": "Estado del decreto",
                  value: decreto.estado,
                  onChange: (e) =>
                    setDecreto({
                      ...{ ...{}, ...decreto },
                      ...{ estado: (e.target as HTMLInputElement).value },
                    }),
                  className: "w-full px-3 py-2 border rounded-control bg-white",
                },
                DECRETO_ESTADOS.map((d) =>
                  React.createElement(
                    "option",
                    { key: d.key, value: d.key },
                    d.label,
                  ),
                ),
              ),
            ),
            React.createElement(
              "div",
              { className: "grid grid-cols-2 gap-2" },
              React.createElement(
                "div",
                null,
                React.createElement(
                  "label",
                  { className: "block font-semibold text-slate-600 mb-1" },
                  "N\xFAmero de Decreto",
                ),
                React.createElement("input", {
                  type: "text",
                  "aria-label": "Número de decreto",
                  value: decreto.numero,
                  onChange: (e) =>
                    setDecreto({
                      ...{ ...{}, ...decreto },
                      ...{ numero: (e.target as HTMLInputElement).value },
                    }),
                  className: "w-full px-3 py-2 border rounded-control",
                }),
              ),
              React.createElement(
                "div",
                null,
                React.createElement(
                  "label",
                  { className: "block font-semibold text-slate-600 mb-1" },
                  "Fecha Publicaci\xF3n",
                ),
                React.createElement("input", {
                  type: "date",
                  "aria-label": "Fecha de publicación",
                  value: decreto.fecha,
                  onChange: (e) =>
                    setDecreto({
                      ...{ ...{}, ...decreto },
                      ...{ fecha: (e.target as HTMLInputElement).value },
                    }),
                  className: "w-full px-3 py-2 border rounded-control",
                }),
              ),
            ),
            React.createElement(
              "p",
              {
                className:
                  "text-xs text-slate-500 bg-slate-50 p-2.5 rounded-control border border-slate-200",
              },
              decreto.nota,
            ),
          ),
          React.createElement(
            "div",
            { className: "flex justify-end" },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleDecretoSaveAndClose,
                disabled: saveStatus === "saving",
                className:
                  "px-4 py-2 rounded-control text-xs font-bold bg-[#0f172a] text-white disabled:opacity-60",
              },
              saveStatus === "saving" ? "Guardando…" : "Guardar y Cerrar",
            ),
          ),
        ),
      ),
    crudModal &&
      React.createElement(
        "div",
        {
          onClick: (e) => {
            if (e.target === e.currentTarget) setCrudModal(null);
          },
          className:
            "fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4",
        },
        React.createElement(
          "div",
          {
            ref: crudDialogRef,
            role: "dialog",
            "aria-modal": "true",
            "aria-labelledby": "crud-modal-title",
            tabIndex: -1,
            className:
              "bg-white rounded-surface shadow-overlay max-w-lg w-full p-5 space-y-3 text-xs",
          },
          React.createElement(
            "h3",
            {
              id: "crud-modal-title",
              className: "text-sm font-bold text-[#0f172a]",
            },
            "Nuevo Expediente Maestro",
          ),
          React.createElement("input", {
            type: "text",
            "aria-label": "Nombre del evento",
            value: crudModal.data.nombre,
            onChange: (e) =>
              setCrudModal({
                ...{ ...{}, ...crudModal },
                ...{
                  data: {
                    ...{ ...{}, ...crudModal.data },
                    ...{ nombre: (e.target as HTMLInputElement).value },
                  },
                },
              }),
            placeholder: "Nombre del evento...",
            className: "w-full px-3 py-2 border rounded-control",
          }),
          React.createElement("input", {
            type: "text",
            "aria-label": "Escenario",
            value: crudModal.data.escenario,
            onChange: (e) =>
              setCrudModal({
                ...{ ...{}, ...crudModal },
                ...{
                  data: {
                    ...{ ...{}, ...crudModal.data },
                    ...{ escenario: (e.target as HTMLInputElement).value },
                  },
                },
              }),
            placeholder: "Escenario...",
            className: "w-full px-3 py-2 border rounded-control",
          }),
          React.createElement(
            "div",
            { className: "grid grid-cols-2 gap-2" },
            React.createElement(
              "select",
              {
                "aria-label": "Tipo de expediente",
                value: crudModal.data.tipo,
                onChange: (e) =>
                  setCrudModal({
                    ...{ ...{}, ...crudModal },
                    ...{
                      data: {
                        ...{ ...{}, ...crudModal.data },
                        ...{
                          tipo: (e.target as HTMLInputElement)
                            .value as ExpedienteTipo,
                        },
                      },
                    },
                  }),
                className: "px-2.5 py-2 border rounded-control bg-white",
              },
              Object.values(EXPEDIENTE_TYPES).map((t) =>
                React.createElement(
                  "option",
                  { key: t.id, value: t.id },
                  t.short,
                ),
              ),
            ),
            React.createElement(
              "select",
              {
                "aria-label": "Perfil del expediente",
                value: crudModal.data.perfil,
                onChange: (e) =>
                  setCrudModal({
                    ...{ ...{}, ...crudModal },
                    ...{
                      data: {
                        ...{ ...{}, ...crudModal.data },
                        ...{ perfil: (e.target as HTMLInputElement).value },
                      },
                    },
                  }),
                className: "px-2.5 py-2 border rounded-control bg-white",
              },
              PERFIL_KEYS.map((pk) =>
                React.createElement(
                  "option",
                  { key: pk, value: pk },
                  PERFILES_MAP[pk].label,
                ),
              ),
            ),
          ),
          React.createElement(
            "div",
            { className: "grid grid-cols-2 gap-2" },
            React.createElement("input", {
              type: "date",
              "aria-label": "Fecha de inicio",
              value: crudModal.data.startDate,
              onChange: (e) =>
                setCrudModal({
                  ...{ ...{}, ...crudModal },
                  ...{
                    data: {
                      ...{ ...{}, ...crudModal.data },
                      ...{ startDate: (e.target as HTMLInputElement).value },
                    },
                  },
                }),
              className: "px-2.5 py-2 border rounded-control",
            }),
            React.createElement("input", {
              type: "date",
              "aria-label": "Fecha de fin",
              value: crudModal.data.endDate,
              onChange: (e) =>
                setCrudModal({
                  ...{ ...{}, ...crudModal },
                  ...{
                    data: {
                      ...{ ...{}, ...crudModal.data },
                      ...{ endDate: (e.target as HTMLInputElement).value },
                    },
                  },
                }),
              className: "px-2.5 py-2 border rounded-control",
            }),
          ),
          React.createElement(
            "div",
            { className: "flex justify-end gap-2 pt-2" },
            React.createElement(
              "button",
              {
                onClick: () => setCrudModal(null),
                className:
                  "px-4 py-2 rounded-control bg-slate-100 font-semibold",
              },
              "Cancelar",
            ),
            React.createElement(
              "button",
              {
                onClick: () => {
                  const d = crudModal.data;
                  if (!d.nombre.trim() || !d.escenario.trim()) return;
                  const newMaster = {
                    ...{
                      ...{
                        id: `M-${Date.now().toString().slice(-4)}`,
                      },
                      ...d,
                    },
                    ...{
                      artistas: "",
                      metadatos: emptyMeta(),
                      requisitos: makeReqs(d.perfil, catalog),
                      requisitosPersonalizados: [],
                      hijos: [],
                    },
                  };
                  const nextMasters = [newMaster, ...masters];
                  setMasters(nextMasters);
                  setCrudModal(null);
                  showToast("Expediente maestro creado.");
                  submitSave({ catalog, masters: nextMasters, decreto });
                },
                className:
                  "px-4 py-2 rounded-control bg-emerald-700 text-white font-bold",
              },
              "Crear",
            ),
          ),
        ),
      ),
    deleteConfirm &&
      React.createElement(
        "div",
        {
          onClick: (e) => {
            if (e.target === e.currentTarget) setDeleteConfirm(null);
          },
          className:
            "fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4",
        },
        React.createElement(
          "div",
          {
            ref: deleteDialogRef,
            role: "dialog",
            "aria-modal": "true",
            "aria-labelledby": "delete-modal-title",
            tabIndex: -1,
            className:
              "bg-white rounded-surface shadow-raised max-w-sm w-full p-5 space-y-4",
          },
          React.createElement(
            "h3",
            {
              id: "delete-modal-title",
              className: "text-sm font-bold text-rose-700",
            },
            "Eliminar Expediente Maestro",
          ),
          React.createElement(
            "p",
            { className: "text-xs text-slate-600" },
            "Se eliminar\xE1 este expediente y sus funciones hijas asociadas.",
          ),
          React.createElement(
            "div",
            { className: "flex justify-end gap-2" },
            React.createElement(
              "button",
              {
                onClick: () => setDeleteConfirm(null),
                className:
                  "px-3 py-1.5 rounded-control bg-slate-100 text-xs font-semibold",
              },
              "Cancelar",
            ),
            React.createElement(
              "button",
              {
                onClick: () => {
                  const nextMasters = masters.filter(
                    (m) => m.id !== deleteConfirm,
                  );
                  setMasters(nextMasters);
                  setDeleteConfirm(null);
                  showToast("Expediente eliminado.");
                  submitSave({ catalog, masters: nextMasters, decreto });
                },
                className:
                  "px-3 py-1.5 rounded-control bg-rose-700 text-white text-xs font-bold",
              },
              "Eliminar",
            ),
          ),
        ),
      ),
    confirmResetOpen &&
      React.createElement(
        "div",
        {
          onClick: (e) => {
            if (e.target === e.currentTarget) setConfirmResetOpen(false);
          },
          className:
            "fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4",
        },
        React.createElement(
          "div",
          {
            ref: resetDialogRef,
            role: "dialog",
            "aria-modal": "true",
            "aria-labelledby": "reset-modal-title",
            tabIndex: -1,
            className:
              "bg-white rounded-surface shadow-raised max-w-md w-full p-5 space-y-4",
          },
          React.createElement(
            "h3",
            {
              id: "reset-modal-title",
              className: "text-sm font-bold text-[#0f172a]",
            },
            "Restaurar Base V13 (Jer\xE1rquico)",
          ),
          React.createElement(
            "p",
            { className: "text-xs text-slate-600" },
            "Se restablecer\xE1n los 84 expedientes maestros y 78 sub-funciones hijas originales. Descarga un respaldo JSON antes si tienes cambios guardados.",
          ),
          React.createElement(
            "div",
            { className: "flex justify-end gap-2" },
            React.createElement(
              "button",
              {
                onClick: () => setConfirmResetOpen(false),
                className:
                  "px-3 py-1.5 rounded-control bg-slate-100 text-xs font-semibold",
              },
              "Cancelar",
            ),
            React.createElement(
              "button",
              {
                onClick: handleRestoreBase,
                className:
                  "px-3 py-1.5 rounded-control bg-rose-700 text-white text-xs font-bold",
              },
              "Restaurar",
            ),
          ),
        ),
      ),
  );
}
