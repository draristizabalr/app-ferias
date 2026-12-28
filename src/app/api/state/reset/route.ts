import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth/http";
import { resetState } from "@/lib/state/repository";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = requireAuth(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || (body as { confirm?: unknown }).confirm !== "RESET") {
    return NextResponse.json(
      { error: 'Confirmación requerida: {"confirm":"RESET"}' },
      { status: 400 },
    );
  }
  const state = await resetState(prisma, {
    username: auth.payload.username,
    userId: auth.payload.uid,
  });
  return NextResponse.json(state);
}
