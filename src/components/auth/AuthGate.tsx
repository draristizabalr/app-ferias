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
    <main className="min-h-screen bg-[#0b1220] text-white flex items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto w-12 h-12 rounded-surface bg-gradient-to-br from-[#1e3a8a] to-emerald-600 flex items-center justify-center border border-white/15">
          <Building2 className="w-6 h-6" />
        </div>
        {status.kind === "checking" ? (
          <p className="mt-4 text-sm text-slate-300">Verificando sesión…</p>
        ) : (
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
        )}
      </div>
    </main>
  );
}
