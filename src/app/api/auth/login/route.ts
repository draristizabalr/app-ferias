import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminCredentials } from "@/lib/auth/credentials";
import { createAuthToken, JWT_TTL_SECONDS } from "@/lib/auth/jwt";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Usuario y contraseña requeridos" },
      { status: 400 },
    );
  }

  const { username, password } = parsed.data;
  if (!verifyAdminCredentials(username, password)) {
    return NextResponse.json(
      { error: "Credenciales inválidas" },
      { status: 401 },
    );
  }

  let token: string;
  try {
    token = createAuthToken(username);
  } catch {
    return NextResponse.json(
      { error: "Autenticación no configurada" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    { token, user: { username, role: "ADMIN" }, expiresIn: JWT_TTL_SECONDS },
    { headers: { "Cache-Control": "no-store" } },
  );
}
