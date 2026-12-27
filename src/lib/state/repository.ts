import { Prisma, type PrismaClient } from "@prisma/client";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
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
  ifMatch?: string | null,
): Promise<StoredState | null> {
  const data = {
    catalog: JSON.stringify(state.catalog),
    masters: JSON.stringify(state.masters),
    decreto: JSON.stringify(state.decreto),
    version: STATE_VERSION,
  };
  const current = await db.feriaState.findUnique({ where: { id: STATE_ID } });
  if (ifMatch && current && current.updatedAt.toISOString() !== ifMatch)
    return null;
  try {
    const row = current
      ? await db.feriaState.update({
          where: { id: STATE_ID, updatedAt: current.updatedAt },
          data,
        })
      : await db.feriaState.create({ data: { id: STATE_ID, ...data } });
    return parseRow(row);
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

export async function resetState(db: PrismaClient): Promise<StoredState> {
  const saved = await saveState(db, createInitialState());
  if (!saved) throw new Error("No se pudo restaurar el estado");
  return saved;
}

export function requireToken(request: Request): NextResponse | null {
  const expected = Buffer.from(process.env.FERIA_API_TOKEN ?? "");
  const auth = request.headers.get("authorization") ?? "";
  const provided = Buffer.from(auth.replace(/^Bearer /, ""));
  const same = expected.length > 0 && expected.length === provided.length;
  if (same && timingSafeEqual(expected, provided)) return null;
  return NextResponse.json({ error: "No autorizado" }, { status: 401 });
}
