import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { q1 } from "@/lib/db";
import { GUEST_COOKIE, cookieOpts } from "@/lib/auth";

const findGuest = (token: string) => q1<{ id: string }>("select id from guests where token = $1 and removed_at is null", [token]);

// Lien perso : pose le cookie de session puis renvoie vers l'accueil.
// Si l'appareil est déjà connecté avec l'invitation de quelqu'un d'autre, on demande d'abord confirmation.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const guest = await findGuest(token);
  if (!guest) return NextResponse.redirect(new URL("/?lien=invalide", req.url));
  const current = (await cookies()).get(GUEST_COOKIE)?.value;
  if (current && current !== token && (await findGuest(current))) {
    return NextResponse.redirect(new URL(`/i/${encodeURIComponent(token)}/confirmer`, req.url));
  }
  const res = NextResponse.redirect(new URL("/", req.url));
  res.cookies.set(GUEST_COOKIE, token, cookieOpts);
  return res;
}
