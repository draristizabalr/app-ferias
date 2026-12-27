import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = requireAuth(request);
  if ("response" in auth) return auth.response;

  return NextResponse.json(
    {
      user: {
        username: auth.payload.username,
        role: auth.payload.role,
      },
      expiresAt: new Date(auth.payload.exp * 1000).toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
