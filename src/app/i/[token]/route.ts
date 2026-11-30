import { NextResponse } from "next/server";
import { q1 } from "@/lib/db";
import { GUEST_COOKIE, cookieOpts } from "@/lib/auth";

// Lien perso : pose le cookie de session puis renvoie vers l'accueil.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const guest = await q1("select id from guests where token = $1 and removed_at is null", [token]);
  const res = NextResponse.redirect(new URL(guest ? "/" : "/?lien=invalide", req.url));
  if (guest) res.cookies.set(GUEST_COOKIE, token, cookieOpts);
  return res;
}
