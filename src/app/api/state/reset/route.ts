import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireToken, resetState } from "@/lib/state/repository";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || (body as { confirm?: unknown }).confirm !== "RESET") {
    return NextResponse.json(
      { error: 'Confirmación requerida: {"confirm":"RESET"}' },
      { status: 400 },
    );
  }
  const state = await resetState(prisma);
  return NextResponse.json(state);
}
