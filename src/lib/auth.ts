import { cookies } from "next/headers";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { q1 } from "./db";

export const GUEST_COOKIE = "rv_guest";
export const ADMIN_COOKIE = "rv_admin";
const YEAR = 60 * 60 * 24 * 365;

export const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: YEAR,
};

export function newToken(bytes = 16): string {
  return randomBytes(bytes).toString("base64url");
}

export type Me = {
  id: string;
  token: string;
  first_name: string;
  last_name: string;
  photo_v: number;
  email: string | null;
  email_consent_at: Date | null;
  first_seen_at: Date | null;
  first_answer_at: Date | null;
  news_seen_at: Date | null;
};

export async function currentGuest(): Promise<Me | null> {
  const token = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!token) return null;
  return q1<Me>(
    `select id, token, first_name, last_name, photo_v, email, email_consent_at, first_seen_at, first_answer_at, news_seen_at
     from guests where token = $1 and removed_at is null`,
    [token],
  );
}

// En dessous de 12 caractères, le code se devine trop vite : l'espace organisateur reste fermé.
export const MIN_ADMIN_CODE = 12;
export function adminCodeReady(): boolean {
  return (process.env.ADMIN_CODE ?? "").length >= MIN_ADMIN_CODE;
}

// Le cookie admin contient une empreinte du code, jamais le code lui-même.
function adminStamp(): string | null {
  const code = process.env.ADMIN_CODE;
  if (!code || !adminCodeReady()) return null;
  return createHash("sha256").update("rv-admin:" + code).digest("base64url");
}

export function checkAdminCode(input: string): string | null {
  const code = process.env.ADMIN_CODE;
  if (!code || !adminCodeReady()) return null;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(code).digest();
  return timingSafeEqual(a, b) ? adminStamp() : null;
}

export async function isAdmin(): Promise<boolean> {
  const stamp = adminStamp();
  const value = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!stamp && !!value && value === stamp;
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(message: string, status = 400) {
  return json({ error: message }, status);
}

export function parisToday(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
}
