import type { FeriaState, MasterExp } from "@/lib/feria/types";

export interface StateActor {
  username: string;
  userId?: string | null;
}

export type ChangeAction = "INIT" | "UPDATE" | "RESET" | "SEED";

export interface SectionSummary {
  added: number;
  changed: number;
  removed: number;
}

export interface MastersSummary extends SectionSummary {
  childrenAdded: number;
  childrenChanged: number;
  childrenRemoved: number;
}

export interface StateChangeSummary {
  catalog: SectionSummary;
  masters: MastersSummary;
  decretoChanged: boolean;
}

function summarizeSection<T extends { id: string }>(
  previous: T[],
  next: T[],
  serialize: (item: T) => string = (item) => JSON.stringify(item),
): SectionSummary {
  const prevById = new Map(previous.map((item) => [item.id, serialize(item)]));
  const nextById = new Map(next.map((item) => [item.id, serialize(item)]));
  let added = 0;
  let changed = 0;
  let removed = 0;
  for (const [id, json] of nextById) {
    const before = prevById.get(id);
    if (before === undefined) added += 1;
    else if (before !== json) changed += 1;
  }
  for (const id of prevById.keys()) {
    if (!nextById.has(id)) removed += 1;
  }
  return { added, changed, removed };
}

function flattenChildren(masters: MasterExp[]) {
  const children = new Map<string, string>();
  for (const master of masters) {
    for (const child of master.hijos) {
      children.set(child.id, JSON.stringify(child));
    }
  }
  return children;
}

function summarizeChildren(
  previous: MasterExp[],
  next: MasterExp[],
): SectionSummary {
  const prevById = flattenChildren(previous);
  const nextById = flattenChildren(next);
  let added = 0;
  let changed = 0;
  let removed = 0;
  for (const [id, json] of nextById) {
    const before = prevById.get(id);
    if (before === undefined) added += 1;
    else if (before !== json) changed += 1;
  }
  for (const id of prevById.keys()) {
    if (!nextById.has(id)) removed += 1;
  }
  return { added, changed, removed };
}

export function summarizeStateChange(
  previous: FeriaState | null,
  next: FeriaState,
): StateChangeSummary {
  const prev = previous ?? {
    catalog: [],
    masters: [],
    decreto: next.decreto,
  };
  const masterCore = (master: MasterExp) =>
    JSON.stringify({ ...master, hijos: undefined });
  const masters = summarizeSection(prev.masters, next.masters, masterCore);
  const children = summarizeChildren(prev.masters, next.masters);
  return {
    catalog: summarizeSection(prev.catalog, next.catalog),
    masters: {
      ...masters,
      childrenAdded: children.added,
      childrenChanged: children.changed,
      childrenRemoved: children.removed,
    },
    decretoChanged:
      previous === null ||
      JSON.stringify(previous.decreto) !== JSON.stringify(next.decreto),
  };
}
