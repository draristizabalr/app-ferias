import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth/http";
import type { AuthTokenPayload } from "@/lib/auth/jwt";
import { getState, saveState } from "@/lib/state/repository";
import { parseFeriaState } from "@/lib/state/validation";

export const dynamic = "force-dynamic";

function actorOf(payload: AuthTokenPayload) {
  return { username: payload.username, userId: payload.uid };
}

export async function GET(request: Request) {
  const auth = requireAuth(request);
  if ("response" in auth) return auth.response;
  const state = await getState(prisma, actorOf(auth.payload));
  return NextResponse.json(state);
}

export async function PUT(request: Request) {
  const auth = requireAuth(request);
  if ("response" in auth) return auth.response;
  const ifMatch = request.headers.get("if-match");
  if (!ifMatch) {
    return NextResponse.json({ error: "Falta If-Match" }, { status: 428 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = parseFeriaState(payload);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: "Estado inválido", issues: parsed.issues },
      { status: 400 },
    );
  }

  const saved = await saveState(
    prisma,
    parsed.state,
    actorOf(auth.payload),
    ifMatch,
  ).catch(() => "error" as const);
  if (saved === "error") {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
  if (!saved) {
    return NextResponse.json(
      { error: "Conflicto de versión" },
      { status: 409 },
    );
  }
  return NextResponse.json(saved);
}
