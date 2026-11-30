import { q } from "@/lib/db";
import { currentGuest, isAdmin, json } from "@/lib/auth";
import { buildState } from "@/lib/state";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await currentGuest();
  // "A rejoint" = a chargé le site pour de vrai (les aperçus de lien des messageries n'exécutent pas ce code).
  if (me && !me.first_seen_at) await q("update guests set first_seen_at = now() where id = $1", [me.id]);
  return json(await buildState(me, await isAdmin()));
}
