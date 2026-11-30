import { NextResponse } from "next/server";
import { q, q1 } from "@/lib/db";
import { currentGuest, fail, json, GUEST_COOKIE, type Me } from "@/lib/auth";
import { loadSettings } from "@/lib/state";
import { TAG_COLORS } from "@/lib/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, max) : "");
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

type Handler = (me: Me, body: any) => Promise<Response>;

const actions: Record<string, Handler> = {
  async availability(me, { optionId, status }) {
    if (!isId(optionId)) return fail("Weekend inconnu");
    if (!(await loadSettings()).pollOpen) return fail("Le sondage est fermé", 409);
    if (status === null) {
      await q("delete from availabilities where guest_id = $1 and option_id = $2", [me.id, optionId]);
      return json({ ok: true });
    }
    if (!["yes", "maybe", "no"].includes(status)) return fail("Réponse invalide");
    if (!(await q1("select 1 from date_options where id = $1", [optionId]))) return fail("Weekend inconnu");
    await q(
      `insert into availabilities (guest_id, option_id, status) values ($1, $2, $3)
       on conflict (guest_id, option_id) do update set status = excluded.status, updated_at = now()`,
      [me.id, optionId, status],
    );
    await q("update guests set first_answer_at = now() where id = $1 and first_answer_at is null", [me.id]);
    return json({ ok: true });
  },

  async profile(me, { firstName, lastName, tagIds }) {
    const first = clean(firstName, 40);
    if (!first) return fail("Le prénom est obligatoire");
    await q("update guests set first_name = $1, last_name = $2 where id = $3", [first, clean(lastName, 40), me.id]);
    if (Array.isArray(tagIds)) {
      const ids = [...new Set(tagIds.filter(isId))].slice(0, 12);
      await q("delete from guest_tags where guest_id = $1", [me.id]);
      for (const id of ids) {
        await q(
          `insert into guest_tags (guest_id, tag_id) select $1, id from tags where id = $2 on conflict do nothing`,
          [me.id, id],
        );
      }
    }
    return json({ ok: true });
  },

  async tag(me, { name }) {
    const n = clean(name, 24);
    if (n.length < 2) return fail("Nom de groupe trop court");
    let tag = await q1<{ id: string }>("select id from tags where lower(name) = lower($1)", [n]);
    if (!tag) {
      const count = (await q1<{ n: number }>("select count(*)::int as n from tags"))!.n;
      if (count >= 60) return fail("Trop de groupes, choisis-en un existant");
      tag = await q1<{ id: string }>(
        "insert into tags (name, color, created_by) values ($1, $2, $3) returning id",
        [n, TAG_COLORS[count % TAG_COLORS.length], me.id],
      );
    }
    await q("insert into guest_tags (guest_id, tag_id) values ($1, $2) on conflict do nothing", [me.id, tag!.id]);
    return json({ ok: true, id: tag!.id });
  },

  async contact(me, { email, consent }) {
    const e = clean(email, 120).toLowerCase();
    if (!consent || !e) {
      // Pas de consentement = on ne garde pas l'adresse.
      await q("update guests set email = null, email_consent_at = null where id = $1", [me.id]);
      return json({ ok: true });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return fail("Adresse mail invalide");
    await q(
      `update guests set email = $1, email_consent_at = coalesce(case when email = $1 then email_consent_at end, now())
       where id = $2`,
      [e, me.id],
    );
    return json({ ok: true });
  },

  async photo(me, { dataUrl }) {
    if (dataUrl === null) {
      await q("update guests set photo_b64 = null, photo_v = 0 where id = $1", [me.id]);
      return json({ ok: true });
    }
    const prefix = "data:image/jpeg;base64,";
    if (typeof dataUrl !== "string" || !dataUrl.startsWith(prefix)) return fail("Format de photo invalide");
    const b64 = dataUrl.slice(prefix.length);
    if (b64.length > 200_000 || !/^[A-Za-z0-9+/=]+$/.test(b64)) return fail("Photo trop lourde");
    await q(
      "update guests set photo_b64 = $1, photo_v = (extract(epoch from now()))::int where id = $2",
      [b64, me.id],
    );
    return json({ ok: true });
  },

  // Seules les deux personnes concernées peuvent créer, modifier ou supprimer leur lien :
  // "me" est toujours l'une des deux extrémités. Pas d'étape d'acceptation.
  async connection(me, { otherId, level }) {
    if (!isId(otherId) || otherId === me.id) return fail("Personne inconnue");
    const [a, b] = me.id < otherId ? [me.id, otherId] : [otherId, me.id];
    if (level === null) {
      await q("delete from connections where a_id = $1 and b_id = $2", [a, b]);
      return json({ ok: true });
    }
    if (level !== "friend" && level !== "acq") return fail("Niveau invalide");
    if (!(await q1("select 1 from guests where id = $1 and removed_at is null", [otherId]))) {
      return fail("Personne inconnue");
    }
    await q(
      `insert into connections (a_id, b_id, level, updated_by) values ($1, $2, $3, $4)
       on conflict (a_id, b_id) do update set level = excluded.level, updated_by = excluded.updated_by, updated_at = now()`,
      [a, b, level, me.id],
    );
    return json({ ok: true });
  },

  // "Je ne connais pas 3 personnes" : des noms à inviter et/ou un message pour l'organisateur.
  async suggest(me, { names, message }) {
    const n = text(names, 2000);
    const m = text(message, 2000);
    if (!n && !m) return fail("Écris au moins un nom ou un message");
    const count = (await q1<{ n: number }>("select count(*)::int as n from suggestions where guest_id = $1", [me.id]))!.n;
    if (count >= 20) return fail("Tu as déjà envoyé beaucoup de messages, Amaury va les lire");
    await q("insert into suggestions (guest_id, names, message) values ($1, $2, $3)", [me.id, n, m]);
    return json({ ok: true });
  },

  async seenNews(me) {
    await q("update guests set news_seen_at = now() where id = $1", [me.id]);
    return json({ ok: true });
  },

  // "Supprimer mon profil" : on efface photo, mail, groupes, liens et dispos.
  // Seul le nom reste, côté organisateur, pour savoir que la personne s'est retirée.
  async leave(me) {
    await q("delete from guest_tags where guest_id = $1", [me.id]);
    await q("delete from connections where a_id = $1 or b_id = $1", [me.id]);
    await q("delete from availabilities where guest_id = $1", [me.id]);
    await q("delete from suggestions where guest_id = $1", [me.id]);
    await q(
      `update guests set photo_b64 = null, photo_v = 0, email = null, email_consent_at = null, removed_at = now()
       where id = $1`,
      [me.id],
    );
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(GUEST_COOKIE);
    return res;
  },
};

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const body = await req.json().catch(() => ({}));

  // Désinscription depuis un mail : pas besoin d'être connecté, le jeton suffit.
  if (action === "unsubscribe") {
    const token = clean(body.token, 64);
    const rows = await q(
      "update guests set email = null, email_consent_at = null where unsub_token = $1 returning id",
      [token],
    );
    return rows.length ? json({ ok: true }) : fail("Lien de désinscription invalide", 404);
  }

  const handler = Object.hasOwn(actions, action) ? actions[action] : null;
  if (!handler) return fail("Action inconnue", 404);
  const me = await currentGuest();
  if (!me) return fail("Ouvre ton lien perso pour continuer", 401);
  return handler(me, body ?? {});
}
