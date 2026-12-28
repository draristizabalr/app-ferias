"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { Building2, CircleAlert, LogOut } from "lucide-react";
import FeriaApp from "@/components/feria/FeriaApp";
import { clearStoredToken, getStoredToken } from "@/lib/auth/session";
import type { FeriaState } from "@/lib/feria/types";

interface LoadedState {
  initialState: FeriaState;
  initialRevision: string;
}

type GateStatus =
  | { kind: "checking" }
  | { kind: "ready"; loaded: LoadedState }
  | { kind: "error"; message: string };

export default function AuthGate() {
  const router = useRouter();
  const [status, setStatus] = React.useState<GateStatus>({
    kind: "checking",
  });

  const redirectToLogin = React.useCallback(() => {
    clearStoredToken();
    router.replace("/login");
  }, [router]);

  React.useEffect(() => {
    const controller = new AbortController();
    const token = getStoredToken();
    if (!token) {
      redirectToLogin();
      return;
    }

    const headers = { authorization: `Bearer ${token}` };
    (async () => {
      try {
        const session = await fetch("/api/auth/me", {
          headers,
          signal: controller.signal,
          cache: "no-store",
        });
        if (session.status === 401) {
          redirectToLogin();
          return;
        }
        if (!session.ok) {
          setStatus({
            kind: "error",
            message: "No se pudo verificar la sesión.",
          });
          return;
        }

        const stateRes = await fetch("/api/state", {
          headers,
          signal: controller.signal,
          cache: "no-store",
        });
        if (stateRes.status === 401) {
          redirectToLogin();
          return;
        }
        if (!stateRes.ok) {
          setStatus({
            kind: "error",
            message: "No se pudo cargar el estado de la feria.",
          });
          return;
        }
        const data = (await stateRes.json()) as {
          catalog: FeriaState["catalog"];
          masters: FeriaState["masters"];
          decreto: FeriaState["decreto"];
          updatedAt: string;
        };
        setStatus({
          kind: "ready",
          loaded: {
            initialState: {
              catalog: data.catalog,
              masters: data.masters,
              decreto: data.decreto,
            },
            initialRevision: data.updatedAt,
          },
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setStatus({
          kind: "error",
          message: "No se pudo conectar con el servidor.",
        });
      }
    })();

    return () => controller.abort();
  }, [redirectToLogin]);

  if (status.kind === "ready") {
    return (
      <FeriaApp
        initialState={status.loaded.initialState}
        initialRevision={status.loaded.initialRevision}
      />
    );
  }

  return (
    <main
      aria-busy={status.kind === "checking" ? true : undefined}
      className={`min-h-screen bg-[#0b1220] text-white px-4 ${
        status.kind === "checking"
          ? "py-6"
          : "flex items-center justify-center"
      }`}
    >
      {status.kind === "checking" ? (
        <div className="mx-auto w-full max-w-[1200px] space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-surface bg-gradient-to-br from-[#1e3a8a] to-emerald-600 flex items-center justify-center border border-white/15 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p role="status" className="text-sm font-semibold text-slate-200">
                Verificando sesión…
              </p>
              <p className="text-xs text-slate-400">
                Cargando los datos de la feria
              </p>
            </div>
          </div>
          <div aria-hidden="true" className="space-y-5">
            <div className="h-14 w-full rounded-surface bg-white/10 motion-safe:animate-pulse" />
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="h-24 rounded-surface bg-white/10 motion-safe:animate-pulse"
                />
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="h-64 rounded-surface bg-white/10 motion-safe:animate-pulse"
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-sm text-center">
          <div className="mx-auto w-12 h-12 rounded-surface bg-gradient-to-br from-[#1e3a8a] to-emerald-600 flex items-center justify-center border border-white/15">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="mt-4 space-y-3">
            <p
              role="alert"
              className="inline-flex items-center gap-2 text-sm text-rose-300"
            >
              <CircleAlert className="w-4 h-4" />
              {status.message}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-control text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/15"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={redirectToLogin}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-control text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/15"
              >
                <LogOut className="w-3.5 h-3.5" />
                Ir al login
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
