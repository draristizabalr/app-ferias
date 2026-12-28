import type { PrismaClient } from "@prisma/client";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

export const DEFAULT_ADMIN_USERNAME = "admin";
export const DEFAULT_ADMIN_PASSWORD = "E&M!cVV%";

export interface SeedAdminCredentials {
  username: string;
  password: string;
}

export interface AuthenticatedUser {
  id: string;
  username: string;
  role: string;
}

// Hash de una contraseña aleatoria descartada. Verificarlo cuando el usuario no
// existe mantiene un costo scrypt equivalente y evita filtrar qué usuarios hay.
const DUMMY_PASSWORD_HASH =
  "scrypt$16384$8$1$f8f0CeLXDXANuWW1rlESJw==$rkwOTAa1yb1/bessmm6vDITawkFIR6YvGS8qxxw2sVS3mEJ3vPcn3yAjNTSueWoCAZaB3+YQJUPTr2m78XP39Q==";

export function seedAdminCredentials(
  env: Record<string, string | undefined> = process.env,
): SeedAdminCredentials {
  const username = env.ADMIN_USERNAME?.trim();
  const password = env.ADMIN_PASSWORD;
  return {
    username:
      username && username.length > 0 ? username : DEFAULT_ADMIN_USERNAME,
    password:
      password && password.length > 0 ? password : DEFAULT_ADMIN_PASSWORD,
  };
}

export async function ensureSeedAdminUser(
  db: PrismaClient,
  env: Record<string, string | undefined> = process.env,
) {
  const { username, password } = seedAdminCredentials(env);
  const existing = await db.user.findUnique({ where: { username } });
  if (existing) return existing;
  const passwordHash = await hashPassword(password);
  return db.user.create({
    data: { username, passwordHash, role: "ADMIN" },
  });
}

export async function verifyUserCredentials(
  db: PrismaClient,
  username: string,
  password: string,
): Promise<AuthenticatedUser | null> {
  const user = await db.user.findUnique({ where: { username } });
  if (!user) {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    return null;
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return null;
  return { id: user.id, username: user.username, role: user.role };
}
