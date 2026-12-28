import { Save } from "lucide-react";
import type { SaveStatus } from "@/lib/state/save-flow";

export const SAVING_LABEL = "Guardando…";

export function saveStatusLabel(status: SaveStatus, isDirty: boolean): string {
  if (status === "saving") return SAVING_LABEL;
  if (status === "error") return "Error al guardar";
  if (isDirty) return "Cambios sin guardar";
  return status === "saved" ? "Guardado" : "Sin cambios";
}

function saveStatusTone(status: SaveStatus, isDirty: boolean): string {
  if (status === "error") {
    return "bg-rose-500/20 text-rose-200 border-rose-400/30";
  }
  if (status === "saving") {
    return "bg-sky-500/20 text-sky-200 border-sky-400/30";
  }
  if (isDirty) {
    return "bg-amber-500/20 text-amber-200 border-amber-400/30";
  }
  return "bg-emerald-500/20 text-emerald-300 border-emerald-400/30";
}

export function SaveStatusBadge({
  status,
  isDirty,
}: {
  status: SaveStatus;
  isDirty: boolean;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border ${saveStatusTone(status, isDirty)}`}
    >
      <Save className="w-3 h-3" />
      {saveStatusLabel(status, isDirty)}
    </span>
  );
}

export function SaveChangesButton({
  status,
  isDirty,
  onClick,
  variant = "panel",
  title,
}: {
  status: SaveStatus;
  isDirty: boolean;
  onClick: () => void;
  variant?: "header" | "panel";
  title?: string;
}) {
  const active = isDirty && status !== "saving";
  const disabled = status === "saving" || !isDirty;
  const tone =
    variant === "header"
      ? active
        ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500"
        : "bg-white/10 text-slate-300 border-white/15 cursor-not-allowed"
      : active
        ? "bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-600"
        : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-bold border motion-safe:transition ${tone}`}
    >
      <Save className="w-3.5 h-3.5" />
      {status === "saving" ? SAVING_LABEL : "Guardar cambios"}
    </button>
  );
}
