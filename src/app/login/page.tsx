"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React from "react";
import { Building2, CircleAlert, Lock, LogIn, User } from "lucide-react";
import {
  clearStoredToken,
  getStoredToken,
  storeToken,
} from "@/lib/auth/session";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const existing = getStoredToken();
    if (!existing) return;
    let cancelled = false;
    fetch("/api/auth/me", {
      headers: { authorization: `Bearer ${existing}` },
      cache: "no-store",
    })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) router.replace("/");
        else clearStoredToken();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as {
        token?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.token) {
        setError(data?.error ?? "No se pudo iniciar sesión");
        return;
      }
      if (!storeToken(data.token)) {
        setError("No se pudo guardar la sesión en este navegador");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("No se pudo conectar con el servidor");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0b1220] text-white flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-surface bg-gradient-to-br from-[#1e3a8a] to-emerald-600 flex items-center justify-center border border-white/15 shrink-0">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight">
              Alcaldía de Manizales · Secretaría del Interior
            </h1>
            <p className="text-xs text-slate-300">
              Control Feria 70° (2027) · Unidad de Seguridad Ciudadana
            </p>
          </div>
        </div>

        <section className="bg-white text-slate-900 rounded-surface shadow-overlay border border-slate-200 p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#0f172a]">Iniciar sesión</h2>
            <p className="text-sm text-slate-600 mt-1">
              Ingresá con tu cuenta para acceder al tablero y a los servicios
              del backend.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            aria-busy={submitting}
            className="space-y-4"
          >
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                Usuario
              </span>
              <div className="relative mt-1.5">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  required
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "login-error" : undefined}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="w-full rounded-control border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
                  placeholder="admin"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                Contraseña
              </span>
              <div className="relative mt-1.5">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "login-error" : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-control border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
                  placeholder="••••••••"
                />
              </div>
            </label>

            {error ? (
              <p
                id="login-error"
                role="alert"
                className="flex items-start gap-2 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                <CircleAlert className="w-4 h-4 mt-0.5 shrink-0" />
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-control bg-[#0f172a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1e293b] disabled:opacity-60"
            >
              {submitting ? (
                "Ingresando…"
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  Ingresar
                </>
              )}
            </button>
          </form>
        </section>

        <p className="mt-4 text-center text-xs text-slate-400">
          Acceso restringido ·{" "}
          <Link href="/" className="text-slate-300 underline hover:text-white">
            Ir al tablero
          </Link>
        </p>
      </div>
    </main>
  );
}
