import { NextResponse } from "next/server";
import { q, q1 } from "@/lib/db";
import { ADMIN_COOKIE, GUEST_COOKIE, MIN_ADMIN_CODE, adminCodeReady, checkAdminCode, cookieOpts, fail, isAdmin, json, newToken } from "@/lib/auth";
import { loadSettings } from "@/lib/state";
import { mailConfigured, sendToAll, type Recipient } from "@/lib/mail";
import { TAG_COLORS } from "@/lib/schema";
import { weekendsAround } from "@/lib/weekends";

export const maxDuration = 60;
// Essais ratés tolérés en 15 minutes : par adresse réseau, et pour tout le monde réuni.
const TRIES_PER_IP = 10;
const TRIES_ALL = 50;

// Adresse du visiteur. Sur Vercel, x-real-ip est posé par Vercel lui-même et ne peut pas être imité.
function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "inconnue";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");

async function tagIdByName(name: string): Promise<string> {
  const found = await q1<{ id: string }>("select id from tags where lower(name) = lower($1)", [name]);
  if (found) return found.id;
  const count = (await q1<{ n: number }>("select count(*)::int as n from tags"))!.n;
  const row = await q1<{ id: string }>("insert into tags (name, color) values ($1, $2) returning id", [
    name,
    TAG_COLORS[count % TAG_COLORS.length],
  ]);
  return row!.id;
}

async function adminState() {
  const [guests, guestTags, mails, settings] = await Promise.all([
    q(`select g.id, g.token, g.first_name, g.last_name, g.email, g.email_consent_at, g.essential,
              g.first_seen_at, g.removed_at, g.photo_v,
              (select count(*)::int from availabilities a where a.guest_id = g.id) as answers,
              (select count(*)::int from connections c where c.a_id = g.id or c.b_id = g.id) as links
       from guests g order by lower(g.first_name), lower(g.last_name)`),
    q("select guest_id, tag_id from guest_tags"),
    q("select id, subject, audience, sent_count, failed_count, created_at from mail_log order by created_at desc limit 30"),
    loadSettings(),
  ]);
  const [tags, options, avail, news, suggestions] = await Promise.all([
    q("select id, name, color from tags order by created_at, name"),
    q("select id, start_date, end_date, label from date_options order by start_date"),
    q("select guest_id, option_id, status from availabilities"),
    q("select id, title, body, created_at from news order by created_at desc"),
    q(`select s.id, s.names, s.message, s.handled_at, s.created_at, g.first_name, g.last_name
       from suggestions s left join guests g on g.id = s.guest_id order by s.handled_at nulls first, s.created_at desc`),
  ]);
  const byGuest = new Map<string, string[]>();
  for (const r of guestTags) byGuest.set(r.guest_id, [...(byGuest.get(r.guest_id) ?? []), r.tag_id]);
  return {
    settings,
    mailConfigured: mailConfigured(),
    tags,
    options: options.map((o) => ({ id: o.id, start: o.start_date, end: o.end_date, label: o.label })),
    availabilities: avail.map((a) => ({ g: a.guest_id, o: a.option_id, s: a.status })),
    guests: guests.map((g) => ({
      id: g.id,
      token: g.token,
      firstName: g.first_name,
      lastName: g.last_name,
      email: g.email_consent_at ? g.email : null,
      essential: g.essential,
      joined: !!g.first_seen_at,
      removed: !!g.removed_at,
      hasPhoto: g.photo_v > 0,
      answers: g.answers,
      links: g.links,
      tagIds: byGuest.get(g.id) ?? [],
    })),
    mails,
    news: news.map((n) => ({ id: n.id, title: n.title, body: n.body, at: new Date(n.created_at).toISOString() })),
    suggestions: suggestions.map((s) => ({
      id: s.id,
      from: `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim() || "Quelqu'un",
      names: s.names,
      message: s.message,
      handled: !!s.handled_at,
      at: new Date(s.created_at).toISOString(),
    })),
  };
}

type Handler = (body: any, req: Request) => Promise<Response>;

const actions: Record<string, Handler> = {
  async state() {
    return json(await adminState());
  },

  // Une personne par ligne : "Prénom Nom ; groupe1, groupe2"
  async addGuests({ lines }) {
    const list = String(lines ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 300);
    let added = 0;
    for (const line of list) {
      const [namePart, tagPart = ""] = line.split(";");
      const words = clean(namePart, 80).split(" ").filter(Boolean);
      if (!words.length) continue;
      const guest = await q1<{ id: string }>(
        "insert into guests (token, unsub_token, first_name, last_name) values ($1, $2, $3, $4) returning id",
        [newToken(), newToken(), words[0], words.slice(1).join(" ")],
      );
      for (const raw of tagPart.split(",")) {
        const name = clean(raw, 24);
        if (name.length < 2) continue;
        await q("insert into guest_tags (guest_id, tag_id) values ($1, $2) on conflict do nothing", [
          guest!.id,
          await tagIdByName(name),
        ]);
      }
      added++;
    }
    return json({ ok: true, added });
  },

  async updateGuest({ id, firstName, lastName, essential }) {
    if (!isId(id)) return fail("Invité inconnu");
    const first = clean(firstName, 40);
    if (!first) return fail("Le prénom est obligatoire");
    await q("update guests set first_name = $1, last_name = $2, essential = $3 where id = $4", [
      first,
      clean(lastName, 40),
      !!essential,
      id,
    ]);
    return json({ ok: true });
  },

  async deleteGuest({ id }) {
    if (!isId(id)) return fail("Invité inconnu");
    await q("delete from guests where id = $1", [id]);
    return json({ ok: true });
  },

  // Ouvre le site "en tant que" cet invité (pour tester, ou pour qu'Amaury prenne sa propre fiche).
  async actAs({ id }) {
    if (!isId(id)) return fail("Invité inconnu");
    const guest = await q1<{ token: string }>("select token from guests where id = $1 and removed_at is null", [id]);
    if (!guest) return fail("Invité inconnu");
    const res = NextResponse.json({ ok: true });
    res.cookies.set(GUEST_COOKIE, guest.token, cookieOpts);
    return res;
  },

  async saveSettings(body) {
    const fields: Record<string, string> = {};
    if ("title" in body) fields.title = clean(body.title, 60) || "Les Retrouvailles";
    if ("host" in body) fields.host = clean(body.host, 40);
    if ("intro" in body) fields.intro = String(body.intro ?? "").trim().slice(0, 4000);
    if ("inviteTemplate" in body) fields.invite_template = String(body.inviteTemplate ?? "").trim().slice(0, 1500);
    if ("deadline" in body) {
      if (body.deadline !== "" && !isDate(body.deadline)) return fail("Date limite invalide");
      fields.deadline = body.deadline;
    }
    if ("chosenOption" in body) {
      if (body.chosenOption !== "" && !isId(body.chosenOption)) return fail("Weekend inconnu");
      fields.chosen_option = body.chosenOption;
    }
    if ("mapGateLinks" in body) fields.map_gate_links = String(Math.max(0, Math.min(20, Number(body.mapGateLinks) || 0)));
    for (const [key, value] of Object.entries(fields)) {
      await q("insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value", [
        key,
        value,
      ]);
    }
    return json({ ok: true });
  },

  // Enregistre la date d'anniversaire et propose les weekends qui en découlent.
  // Les weekends déjà présents (mêmes jours) sont gardés avec leurs réponses ;
  // avec replace, les autres sont supprimés.
  async generateOptions({ birthday, replace }) {
    if (!isDate(birthday) || Number.isNaN(Date.parse(birthday))) return fail("Date d'anniversaire invalide");
    const wanted = weekendsAround(birthday);
    const existing = await q<{ id: string; start_date: string; end_date: string }>("select id, start_date, end_date from date_options");
    const key = (s: string, e: string) => `${s}/${e}`;
    const have = new Set(existing.map((o) => key(o.start_date, o.end_date)));
    const keep = new Set(wanted.map((w) => key(w.start, w.end)));
    let removed = 0;
    if (replace) {
      for (const o of existing) {
        if (keep.has(key(o.start_date, o.end_date))) continue;
        await q("delete from date_options where id = $1", [o.id]);
        await q("update settings set value = '' where key = 'chosen_option' and value = $1", [o.id]);
        removed++;
      }
    }
    let added = 0;
    for (const w of wanted) {
      if (have.has(key(w.start, w.end))) continue;
      await q("insert into date_options (start_date, end_date, label) values ($1, $2, $3)", [w.start, w.end, w.label]);
      added++;
    }
    await q("insert into settings (key, value) values ('birthday', $1) on conflict (key) do update set value = excluded.value", [birthday]);
    return json({ ok: true, added, removed });
  },

  async saveNews({ id, title, body }) {
    const t = clean(title, 120);
    const b = String(body ?? "").replace(/\r/g, "").trim().slice(0, 8000);
    if (!t || !b) return fail("Il faut un titre et un texte");
    if (isId(id)) await q("update news set title = $1, body = $2, updated_at = now() where id = $3", [t, b, id]);
    else await q("insert into news (title, body) values ($1, $2)", [t, b]);
    return json({ ok: true });
  },

  async deleteNews({ id }) {
    if (!isId(id)) return fail("Nouvelle inconnue");
    await q("delete from news where id = $1", [id]);
    return json({ ok: true });
  },

  async handleSuggestion({ id, handled }) {
    if (!isId(id)) return fail("Message inconnu");
    await q("update suggestions set handled_at = $1 where id = $2", [handled ? new Date() : null, id]);
    return json({ ok: true });
  },

  async addOption({ start, end, label }) {
    if (!isDate(start) || !isDate(end) || end < start) return fail("Dates invalides");
    await q("insert into date_options (start_date, end_date, label) values ($1, $2, $3)", [start, end, clean(label, 40)]);
    return json({ ok: true });
  },

  async deleteOption({ id }) {
    if (!isId(id)) return fail("Weekend inconnu");
    await q("delete from date_options where id = $1", [id]);
    await q("update settings set value = '' where key = 'chosen_option' and value = $1", [id]);
    return json({ ok: true });
  },

  async saveTag({ id, name, color }) {
    const n = clean(name, 24);
    if (n.length < 2) return fail("Nom trop court");
    if (!/^#[0-9a-fA-F]{6}$/.test(color ?? "")) return fail("Couleur invalide");
    if (isId(id)) {
      const clash = await q1("select 1 from tags where lower(name) = lower($1) and id <> $2", [n, id]);
      if (clash) return fail("Un groupe porte déjà ce nom");
      await q("update tags set name = $1, color = $2 where id = $3", [n, color, id]);
    } else {
      if (await q1("select 1 from tags where lower(name) = lower($1)", [n])) return fail("Un groupe porte déjà ce nom");
      await q("insert into tags (name, color) values ($1, $2)", [n, color]);
    }
    return json({ ok: true });
  },

  async deleteTag({ id }) {
    if (!isId(id)) return fail("Groupe inconnu");
    await q("delete from tags where id = $1", [id]);
    return json({ ok: true });
  },

  // audience : 'all' (tous ceux qui ont donné leur accord), 'missing' (accord donné mais dispos
  // incomplètes), ou l'id d'un groupe. testTo : envoie un seul exemplaire à cette adresse.
  async sendMail({ subject, body, audience, testTo }, req) {
    const s = clean(subject, 150);
    const b = String(body ?? "").trim().slice(0, 8000);
    if (!s || !b) return fail("Il faut un objet et un message");
    if (!mailConfigured()) return fail("L'envoi de mails n'est pas configuré (variables SMTP)", 409);
    const origin = new URL(req.url).origin;
    let recipients: Recipient[];
    if (testTo) {
      recipients = [{ email: clean(testTo, 120), firstName: "Test", link: origin, unsubLink: origin }];
    } else {
      let rows = await q(
        `select g.id, g.email, g.first_name, g.token, g.unsub_token,
                (select count(*)::int from availabilities a where a.guest_id = g.id) as answers
         from guests g where g.email is not null and g.email_consent_at is not null and g.removed_at is null`,
      );
      if (audience === "missing") {
        const total = (await q1<{ n: number }>("select count(*)::int as n from date_options"))!.n;
        rows = rows.filter((r) => r.answers < total);
      } else if (isId(audience)) {
        const members = new Set((await q("select guest_id from guest_tags where tag_id = $1", [audience])).map((r) => r.guest_id));
        rows = rows.filter((r) => members.has(r.id));
      } else if (audience !== "all") {
        return fail("Destinataires invalides");
      }
      recipients = rows.map((r) => ({
        email: r.email,
        firstName: r.first_name,
        link: `${origin}/i/${r.token}`,
        unsubLink: `${origin}/desinscription/${r.unsub_token}`,
      }));
    }
    if (!recipients.length) return fail("Aucun destinataire");
    const { sent, failed } = await sendToAll(s, b, recipients);
    if (!testTo) {
      await q("insert into mail_log (subject, body, audience, sent_count, failed_count) values ($1, $2, $3, $4, $5)", [
        s,
        b,
        String(audience),
        sent,
        failed.length,
      ]);
    }
    return json({ ok: true, sent, failed });
  },
};

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const body = await req.json().catch(() => ({}));

  if (action === "login") {
    if (!adminCodeReady()) {
      return fail(`L'espace organisateur est fermé : ADMIN_CODE doit faire au moins ${MIN_ADMIN_CODE} caractères.`, 503);
    }
    // Verrou en deux étages : 10 essais ratés depuis une même adresse la bloquent, elle seule ;
    // 50 essais ratés toutes adresses confondues bloquent tout le monde (attaque depuis plusieurs machines).
    // L'essai est noté avant la vérification, pour que des essais lancés en même temps se comptent entre eux.
    // Un essai refusé pendant le verrou n'est pas compté : le verrou tombe 15 minutes après le dernier vrai essai.
    const ip = clientIp(req);
    await q("delete from admin_logins where at < now() - interval '1 day'");
    const attempt = (await q1<{ id: string }>("insert into admin_logins (ok, ip) values (null, $1) returning id", [ip]))!;
    const recent = (await q1<{ mine: number; all: number }>(
      `select count(*) filter (where ip = $1)::int as mine, count(*)::int as all
       from admin_logins where ok is not true and at > now() - interval '15 minutes'`,
      [ip],
    ))!;
    if (recent.mine > TRIES_PER_IP || recent.all > TRIES_ALL) {
      await q("delete from admin_logins where id = $1", [attempt.id]);
      return fail("Trop d'essais ratés : l'espace organisateur est verrouillé pendant 15 minutes.", 429);
    }
    const stamp = checkAdminCode(String(body.code ?? ""));
    await q("update admin_logins set ok = $1 where id = $2", [!!stamp, attempt.id]);
    if (!stamp) {
      await new Promise((r) => setTimeout(r, 800)); // freine les essais en série
      return fail("Code incorrect", 401);
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE, stamp, cookieOpts);
    return res;
  }
  if (!(await isAdmin())) return fail("Accès réservé à l'organisateur", 401);
  if (action === "logout") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(ADMIN_COOKIE);
    return res;
  }
  const handler = Object.hasOwn(actions, action) ? actions[action] : null;
  if (!handler) return fail("Action inconnue", 404);
  return handler(body ?? {}, req);
}
