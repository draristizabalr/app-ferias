import type { PrismaClient } from "@prisma/client";
import { createInitialState } from "@/lib/feria/defaults";
import type { FeriaState } from "@/lib/feria/types";

export const STATE_ID = "default";
export const STATE_VERSION = "v3_jerarquico";

export interface StoredState {
  catalog: FeriaState["catalog"];
  masters: FeriaState["masters"];
  decreto: FeriaState["decreto"];
  version: string;
  updatedAt: string;
}

function parseRow(row: {
  catalog: string;
  masters: string;
  decreto: string;
  version: string;
  updatedAt: Date;
}): StoredState {
  return {
    catalog: JSON.parse(row.catalog) as FeriaState["catalog"],
    masters: JSON.parse(row.masters) as FeriaState["masters"],
    decreto: JSON.parse(row.decreto) as FeriaState["decreto"],
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getState(db: PrismaClient): Promise<StoredState> {
  const existing = await db.feriaState.findUnique({ where: { id: STATE_ID } });
  if (existing) return parseRow(existing);
  return resetState(db);
}

export async function saveState(
  db: PrismaClient,
  state: FeriaState,
): Promise<StoredState> {
  const data = {
    catalog: JSON.stringify(state.catalog),
    masters: JSON.stringify(state.masters),
    decreto: JSON.stringify(state.decreto),
    version: STATE_VERSION,
  };
  const row = await db.feriaState.upsert({
    where: { id: STATE_ID },
    create: { id: STATE_ID, ...data },
    update: data,
  });
  return parseRow(row);
}

export async function resetState(db: PrismaClient): Promise<StoredState> {
  return saveState(db, createInitialState());
}
