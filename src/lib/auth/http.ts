import { NextResponse } from "next/server";
import { authenticateRequest, type AuthTokenPayload } from "@/lib/auth/jwt";

export function requireAuth(
  request: Request,
): { payload: AuthTokenPayload } | { response: NextResponse } {
  const payload = authenticateRequest(request);
  if (!payload) {
    return {
      response: NextResponse.json({ error: "No autorizado" }, { status: 401 }),
    };
  }
  return { payload };
}
