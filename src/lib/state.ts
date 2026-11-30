import { q } from "./db";
import { parisToday, type Me } from "./auth";
import type { AppState, Settings } from "./types";

export async function loadSettings(): Promise<Settings & { inviteTemplate: string }> {
  const rows = await q<{ key: string; value: string }>("select key, value from settings");
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const deadline = m.deadline ?? "";
  const chosenOption = m.chosen_option ?? "";
  return {
    title: m.title ?? "Les Retrouvailles",
    host: m.host ?? "",
    intro: m.intro ?? "",
    birthday: m.birthday ?? "",
    deadline,
    chosenOption,
    mapGateLinks: Number(m.map_gate_links ?? 3) || 0,
    pollOpen: !chosenOption && (!deadline || parisToday() <= deadline),
    inviteTemplate: m.invite_template ?? "",
  };
}

export async function buildState(me: Me | null, admin: boolean): Promise<AppState> {
  const { inviteTemplate: _t, ...settings } = await loadSettings();
  if (!me) {
    return { me: null, settings, guests: [], tags: [], connections: [], options: [], availabilities: [], news: [] };
  }
  const [guests, guestTags, tags, connections, options, avail, early, news, suggested] = await Promise.all([
    q(`select id, first_name, last_name, photo_v, first_seen_at from guests
       where removed_at is null order by lower(first_name), lower(last_name)`),
    q(`select gt.guest_id, gt.tag_id from guest_tags gt join guests g on g.id = gt.guest_id where g.removed_at is null`),
    q(`select id, name, color from tags order by created_at, name`),
    q(`select c.a_id, c.b_id, c.level from connections c
       join guests ga on ga.id = c.a_id join guests gb on gb.id = c.b_id
       where ga.removed_at is null and gb.removed_at is null`),
    q(`select id, start_date, end_date, label from date_options order by start_date`),
    q(`select a.guest_id, a.option_id, a.status from availabilities a
       join guests g on g.id = a.guest_id where g.removed_at is null`),
    q(`select id from guests where first_answer_at is not null and removed_at is null
       order by first_answer_at limit 10`),
    q(`select id, title, body, created_at from news order by created_at desc limit 50`),
    q(`select 1 from suggestions where guest_id = $1 limit 1`, [me.id]),
  ]);
  const tagsByGuest = new Map<string, string[]>();
  for (const r of guestTags) {
    if (!tagsByGuest.has(r.guest_id)) tagsByGuest.set(r.guest_id, []);
    tagsByGuest.get(r.guest_id)!.push(r.tag_id);
  }
  const earlySet = new Set(early.map((r) => r.id));
  return {
    me: {
      id: me.id,
      email: me.email ?? "",
      consent: !!me.email_consent_at,
      isAdmin: admin,
      suggested: suggested.length > 0,
      newsSeenAt: me.news_seen_at ? new Date(me.news_seen_at).toISOString() : null,
    },
    settings,
    guests: guests.map((g) => ({
      id: g.id,
      firstName: g.first_name,
      lastName: g.last_name,
      photoV: g.photo_v,
      tagIds: tagsByGuest.get(g.id) ?? [],
      joined: !!g.first_seen_at,
      early: earlySet.has(g.id),
    })),
    tags: tags.map((t) => ({ id: t.id, name: t.name, color: t.color })),
    connections: connections.map((c) => ({ a: c.a_id, b: c.b_id, level: c.level })),
    options: options.map((o) => ({ id: o.id, start: o.start_date, end: o.end_date, label: o.label })),
    availabilities: avail.map((a) => ({ g: a.guest_id, o: a.option_id, s: a.status })),
    news: news.map((n) => ({ id: n.id, title: n.title, body: n.body, at: new Date(n.created_at).toISOString() })),
  };
}
