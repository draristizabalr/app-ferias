import { createHmac, timingSafeEqual } from "node:crypto";

export const JWT_ISSUER = "app-ferias";
export const JWT_TTL_SECONDS = 60 * 60 * 8;

const DEV_JWT_SECRET = "feria70-dev-secret-change-me";

export interface AuthTokenPayload {
  sub: string;
  username: string;
  uid: string | null;
  role: "ADMIN";
  iss: string;
  iat: number;
  exp: number;
}

function encodeSegment(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decodeSegment<T>(segment: string): T | null {
  try {
    return JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

function signingSecret(): string {
  const configured = process.env.JWT_SECRET;
  if (configured && configured.length > 0) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET no está configurado");
  }
  return DEV_JWT_SECRET;
}

function sign(header: string, payload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");
}

export function createAuthToken(
  username: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  userId: string | null = null,
): string {
  const header = encodeSegment({ alg: "HS256", typ: "JWT" });
  const payload = encodeSegment({
    sub: username,
    username,
    uid: userId ?? null,
    role: "ADMIN",
    iss: JWT_ISSUER,
    iat: nowSeconds,
    exp: nowSeconds + JWT_TTL_SECONDS,
  } satisfies AuthTokenPayload);
  return `${header}.${payload}.${sign(header, payload, signingSecret())}`;
}

export function verifyAuthToken(
  token: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): AuthTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) return null;

  const decodedHeader = decodeSegment<{ alg?: unknown; typ?: unknown }>(header);
  if (!decodedHeader || decodedHeader.alg !== "HS256") return null;

  let expected: string;
  try {
    expected = sign(header, payload, signingSecret());
  } catch {
    return null;
  }
  const providedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return null;
  }

  const decoded = decodeSegment<Partial<AuthTokenPayload>>(payload);
  if (
    !decoded ||
    typeof decoded.username !== "string" ||
    decoded.username.length === 0 ||
    decoded.sub !== decoded.username ||
    decoded.role !== "ADMIN" ||
    decoded.iss !== JWT_ISSUER ||
    typeof decoded.exp !== "number" ||
    decoded.exp <= nowSeconds ||
    (decoded.uid !== undefined &&
      decoded.uid !== null &&
      typeof decoded.uid !== "string")
  ) {
    return null;
  }
  return {
    ...(decoded as AuthTokenPayload),
    uid: typeof decoded.uid === "string" ? decoded.uid : null,
  };
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/.exec(header);
  return match ? match[1] : null;
}

export function authenticateRequest(request: Request): AuthTokenPayload | null {
  const token = bearerToken(request);
  if (!token) return null;
  return verifyAuthToken(token);
}
