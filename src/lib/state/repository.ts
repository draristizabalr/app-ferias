import { Prisma, type PrismaClient } from "@prisma/client";
import { createInitialState } from "@/lib/feria/defaults";
import type { FeriaState } from "@/lib/feria/types";
import {
  summarizeStateChange,
  type ChangeAction,
  type StateActor,
  type StateChangeSummary,
} from "@/lib/state/changes";

export const STATE_ID = "default";
export const STATE_VERSION = "v3_jerarquico";
export const HISTORY_LIMIT = 50;

export interface StoredState {
  catalog: FeriaState["catalog"];
  masters: FeriaState["masters"];
  decreto: FeriaState["decreto"];
  version: string;
  updatedAt: string;
  updatedBy: string | null;
}

export interface StateChangeRecord {
  id: number;
  action: string;
  username: string;
  userId: string | null;
  summary: StateChangeSummary | null;
  createdAt: string;
}

function parseRow(
  row: {
    catalog: string;
    masters: string;
    decreto: string;
    version: string;
    updatedAt: Date;
  },
  updatedBy: string | null,
): StoredState {
  return {
    catalog: JSON.parse(row.catalog) as FeriaState["catalog"],
    masters: JSON.parse(row.masters) as FeriaState["masters"],
    decreto: JSON.parse(row.decreto) as FeriaState["decreto"],
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    updatedBy,
  };
}

async function latestActorUsername(
  db: PrismaClient,
  stateId: string,
): Promise<string | null> {
  const last = await db.stateChange.findFirst({
    where: { stateId },
    orderBy: { id: "desc" },
    select: { username: true },
  });
  return last?.username ?? null;
}

export async function getState(
  db: PrismaClient,
  actor: StateActor,
): Promise<StoredState> {
  const existing = await db.feriaState.findUnique({ where: { id: STATE_ID } });
  if (existing) {
    return parseRow(existing, await latestActorUsername(db, STATE_ID));
  }
  return resetState(db, actor, "INIT");
}

async function writeState(
  db: PrismaClient,
  state: FeriaState,
  actor: StateActor,
  action: ChangeAction,
  ifMatch?: string | null,
): Promise<StoredState | null> {
  const data = {
    catalog: JSON.stringify(state.catalog),
    masters: JSON.stringify(state.masters),
    decreto: JSON.stringify(state.decreto),
    version: STATE_VERSION,
  };
  try {
    return await db.$transaction(async (tx) => {
      const current = await tx.feriaState.findUnique({
        where: { id: STATE_ID },
      });
      if (ifMatch && current && current.updatedAt.toISOString() !== ifMatch) {
        return null;
      }
      const previous = current ? parseRow(current, null) : null;
      const summary = summarizeStateChange(
        previous && {
          catalog: previous.catalog,
          masters: previous.masters,
          decreto: previous.decreto,
        },
        state,
      );
      const row = current
        ? await tx.feriaState.update({
            where: { id: STATE_ID, updatedAt: current.updatedAt },
            data,
          })
        : await tx.feriaState.create({ data: { id: STATE_ID, ...data } });

      let userId = actor.userId ?? null;
      if (userId) {
        const known = await tx.user.findUnique({
          where: { id: userId },
          select: { id: true },
        });
        if (!known) userId = null;
      }
      await tx.stateChange.create({
        data: {
          stateId: STATE_ID,
          userId,
          username: actor.username,
          action,
          summary: JSON.stringify(summary),
        },
      });
      return parseRow(row, actor.username);
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return null;
    }
    throw error;
  }
}

export async function saveState(
  db: PrismaClient,
  state: FeriaState,
  actor: StateActor,
  ifMatch?: string | null,
): Promise<StoredState | null> {
  return writeState(db, state, actor, "UPDATE", ifMatch);
}

export async function resetState(
  db: PrismaClient,
  actor: StateActor,
  action: "RESET" | "INIT" | "SEED" = "RESET",
): Promise<StoredState> {
  const saved = await writeState(db, createInitialState(), actor, action, null);
  if (!saved) throw new Error("No se pudo restaurar el estado");
  return saved;
}

export async function listStateChanges(
  db: PrismaClient,
  limit: number = HISTORY_LIMIT,
): Promise<StateChangeRecord[]> {
  const take = Math.max(1, Math.min(limit, HISTORY_LIMIT));
  const rows = await db.stateChange.findMany({
    where: { stateId: STATE_ID },
    orderBy: { id: "desc" },
    take,
  });
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    username: row.username,
    userId: row.userId,
    summary: row.summary
      ? (JSON.parse(row.summary) as StateChangeSummary)
      : null,
    createdAt: row.createdAt.toISOString(),
  }));
}
