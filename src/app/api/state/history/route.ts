import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth/http";
import { listStateChanges } from "@/lib/state/repository";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = requireAuth(request);
  if ("response" in auth) return auth.response;
  const changes = await listStateChanges(prisma);
  return NextResponse.json({ changes });
}
