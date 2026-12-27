import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resetState } from "@/lib/state/repository";

export const dynamic = "force-dynamic";

export async function POST() {
  const state = await resetState(prisma);
  return NextResponse.json(state);
}
