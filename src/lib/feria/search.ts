type AdminSearchable = {
  nombre: string;
  escenario: string;
  metadatos?: { radicadoGed?: string } | null;
};

/**
 * Single admin search predicate shared by the Admin table and its contextual
 * KPIs so both always reflect the same subset of expedientes.
 */
export function matchesAdminSearch(
  master: AdminSearchable,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay =
    `${master.nombre} ${master.escenario} ${master.metadatos?.radicadoGed ?? ""}`.toLowerCase();
  return hay.includes(q);
}
