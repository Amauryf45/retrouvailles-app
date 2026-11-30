import { NextResponse } from "next/server";
import { q1 } from "@/lib/db";
import { GUEST_COOKIE, cookieOpts, fail } from "@/lib/auth";

// Bascule vers une autre invitation, après confirmation. Seul un formulaire du site lui-même
// est accepté : un autre site ne peut pas changer la session de quelqu'un à son insu.
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let sameSite = false;
  try {
    sameSite = !!origin && !!host && new URL(origin).host === host;
  } catch {}
  if (!sameSite) return fail("Requête refusée", 403);

  const form = await req.formData().catch(() => null);
  const token = String(form?.get("token") ?? "");
  const guest = await q1("select id from guests where token = $1 and removed_at is null", [token]);
  if (!guest) return NextResponse.redirect(new URL("/?lien=invalide", req.url), 303);
  const res = NextResponse.redirect(new URL("/", req.url), 303);
  res.cookies.set(GUEST_COOKIE, token, cookieOpts);
  return res;
}
