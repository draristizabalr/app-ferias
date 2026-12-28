"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="error-boundary m-6 rounded-surface bg-white p-6">
      <h1 className="text-lg font-bold text-slate-900">
        Algo salió mal al cargar la aplicación
      </h1>
      <p className="mt-2 text-sm text-slate-600">{error.message}</p>
      <button
        onClick={reset}
        className="mt-4 rounded-control bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
      >
        Reintentar
      </button>
    </main>
  );
}
