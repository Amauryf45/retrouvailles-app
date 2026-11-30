"use client";
import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { admin, formatRange } from "@/lib/client";
import { Icon, type IconName } from "@/components/Icons";
import type { Availability, DateOption, Settings, Tag } from "@/lib/types";

type AdminGuest = {
  id: string;
  token: string;
  firstName: string;
  lastName: string;
  email: string | null;
  essential: boolean;
  joined: boolean;
  removed: boolean;
  hasPhoto: boolean;
  answers: number;
  links: number;
  tagIds: string[];
};
type AdminState = {
  settings: Settings & { inviteTemplate: string };
  mailConfigured: boolean;
  guests: AdminGuest[];
  tags: Tag[];
  options: DateOption[];
  availabilities: Availability[];
  mails: { id: string; subject: string; audience: string; sent_count: number; failed_count: number; created_at: string }[];
  news: { id: string; title: string; body: string; at: string }[];
  suggestions: { id: string; from: string; names: string; message: string; handled: boolean; at: string }[];
};
type Ctx = { data: AdminState; run: (fn: () => Promise<unknown>, done?: string) => Promise<void> };

const TABS = ["Invités", "Dates", "Groupes", "Nouvelles", "Textes"] as const;
const TAB_ICON: Record<(typeof TABS)[number], IconName> = { Invités: "links", Dates: "dates", Groupes: "groups", Nouvelles: "mail", Textes: "text" };
const DAY = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

async function copy(text: string) {
  await navigator.clipboard.writeText(text);
}

// Messages "Je ne connais pas 3 personnes" : des noms proposés et un mot pour l'organisateur.
function Suggestions({ data, run, onUse }: Ctx & { onUse: (names: string) => void }) {
  const [showDone, setShowDone] = useState(false);
  const todo = data.suggestions.filter((s) => !s.handled);
  const done = data.suggestions.filter((s) => s.handled);
  if (!data.suggestions.length) return null;
  const list = showDone ? data.suggestions : todo;
  return (
    <div className="panel space-y-4">
      <h2 className="text-xl font-extrabold">Propositions des invités {todo.length > 0 && <span className="badge ml-2">{todo.length}</span>}</h2>
      {todo.length === 0 && !showDone && <p className="text-sm text-soft">Tout est traité.</p>}
      <ul className="space-y-5">
        {list.map((s) => (
          <li key={s.id} className={s.handled ? "opacity-50" : ""}>
            <p className="text-sm text-soft">
              {s.from}, le {DAY(s.at)}
            </p>
            {s.names && <p className="mt-1 whitespace-pre-line font-semibold">{s.names}</p>}
            {s.message && <p className="mt-1 whitespace-pre-line text-soft">« {s.message} »</p>}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {s.names && !s.handled && (
                <button type="button" className="mini" onClick={() => onUse(s.names)}>
                  Mettre ces noms dans la liste à ajouter
                </button>
              )}
              <button type="button" className="link" onClick={() => run(() => admin("handleSuggestion", { id: s.id, handled: !s.handled }))}>
                {s.handled ? "Remettre à traiter" : "Marquer comme traité"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <button type="button" className="link text-sm" onClick={() => setShowDone(!showDone)}>
          {showDone ? "Cacher les messages traités" : `Voir les ${done.length} message${done.length > 1 ? "s" : ""} traité${done.length > 1 ? "s" : ""}`}
        </button>
      )}
    </div>
  );
}

function Guests({ data, run }: Ctx) {
  const [lines, setLines] = useState("");
  const [filter, setFilter] = useState<"all" | "unopened" | "unanswered">("all");
  const [copied, setCopied] = useState("");
  const active = data.guests.filter((g) => !g.removed);
  const total = data.options.length;
  const shown = data.guests.filter((g) => (filter === "unopened" ? !g.joined && !g.removed : filter === "unanswered" ? g.answers < total && !g.removed : true));
  const link = (g: AdminGuest) => `${location.origin}/i/${g.token}`;
  const message = (g: AdminGuest) => data.settings.inviteTemplate.replaceAll("{prenom}", g.firstName).replaceAll("{lien}", link(g));
  const flash = (key: string, text: string) => copy(text).then(() => { setCopied(key); setTimeout(() => setCopied(""), 1500); });

  return (
    <div className="space-y-5">
      <p className="panel font-semibold">
        {active.length} invités, {active.filter((g) => g.joined).length} ont ouvert leur lien, {active.filter((g) => g.answers > 0).length} ont
        répondu au sondage, {active.filter((g) => g.email).length} veulent les mails.
      </p>
      <Suggestions data={data} run={run} onUse={(names) => setLines((cur) => [cur.trim(), names.trim()].filter(Boolean).join("\n"))} />
      <form
        className="panel space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => admin("addGuests", { lines }).then(() => setLines("")), "Invités ajoutés");
        }}
      >
        <h2 className="text-xl font-extrabold">Ajouter des invités</h2>
        <p className="text-sm text-soft">Une personne par ligne. Les groupes viennent après un point-virgule, séparés par des virgules.</p>
        <textarea className="field h-32 font-mono text-sm" value={lines} onChange={(e) => setLines(e.target.value)} placeholder={"Camille Martin ; Lycée, Sport\nLéo Durand ; Prépa"} aria-label="Liste d'invités à ajouter" />
        <button className="btn" disabled={!lines.trim()}>
          Ajouter à la liste
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {([["all", "Tous"], ["unopened", "Lien pas ouvert"], ["unanswered", "Dispos incomplètes"]] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className="chip" style={filter === key ? { background: "var(--color-ink)", borderColor: "var(--color-ink)", color: "var(--color-paper)" } : { background: "var(--color-card)", borderColor: "var(--color-line)", color: "var(--color-soft)" }}>
            {label}
          </button>
        ))}
      </div>

      <ul>
        {shown.map((g) => (
          <li key={g.id} className={`rule py-4 ${g.removed ? "opacity-50" : ""}`}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="font-bold">
                {g.firstName} {g.lastName} {g.essential && <span title="Indispensable" className="text-sun">★</span>}
              </p>
              {g.tagIds.map((t) => {
                const tag = data.tags.find((x) => x.id === t);
                return tag ? (
                  <span key={t} className="text-xs font-bold" style={{ color: tag.color }}>
                    {tag.name}
                  </span>
                ) : null;
              })}
            </div>
            <p className="mt-0.5 text-sm text-soft">
              {g.removed
                ? "A supprimé son profil"
                : [
                    g.joined ? "lien ouvert" : "lien pas ouvert",
                    `dispos ${g.answers}/${total}`,
                    `${g.links} liens`,
                    g.hasPhoto ? "photo" : "sans photo",
                    g.email ?? "pas de mail",
                  ].join(", ")}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {!g.removed && (
                <>
                  <button type="button" className="mini" onClick={() => flash(g.id + "m", message(g))}>
                    {copied === g.id + "m" ? "Copié" : "Copier le message"}
                  </button>
                  <a className="mini" href={`https://wa.me/?text=${encodeURIComponent(message(g))}`} target="_blank" rel="noreferrer">
                    WhatsApp
                  </a>
                  <button type="button" className="link" onClick={() => flash(g.id + "l", link(g))}>
                    {copied === g.id + "l" ? "Copié" : "Lien"}
                  </button>
                  <button type="button" className="link" aria-pressed={g.essential} onClick={() => run(() => admin("updateGuest", { ...g, essential: !g.essential }))}>
                    {g.essential ? "Retirer ★" : "★ Indispensable"}
                  </button>
                  <button type="button" className="link" onClick={() => run(() => admin("actAs", { id: g.id }).then(() => { location.href = "/"; }))}>
                    Ouvrir comme
                  </button>
                </>
              )}
              <button
                type="button"
                className="link text-soft"
                onClick={() => {
                  if (confirm(`Retirer définitivement ${g.firstName} ${g.lastName} de la liste, avec toutes ses réponses ?`)) run(() => admin("deleteGuest", { id: g.id }));
                }}
              >
                Retirer
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Dates({ data, run }: Ctx) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [label, setLabel] = useState("");
  const essential = new Set(data.guests.filter((g) => g.essential && !g.removed).map((g) => g.id));
  const rows = data.options.map((o) => {
    const a = data.availabilities.filter((x) => x.o === o.id);
    const yes = a.filter((x) => x.s === "yes");
    const maybe = a.filter((x) => x.s === "maybe");
    return {
      o,
      yes: yes.length,
      maybe: maybe.length,
      no: a.length - yes.length - maybe.length,
      score: yes.length + maybe.length / 2,
      essYes: yes.filter((x) => essential.has(x.g)).length,
      essNo: a.filter((x) => x.s === "no" && essential.has(x.g)).length,
    };
  });
  const best = Math.max(0, ...rows.map((r) => r.score));
  const answered = data.availabilities.length > 0;
  return (
    <div className="space-y-5">
      <form
        className="panel space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const birthday = new FormData(e.currentTarget).get("birthday");
          const replace = data.options.length > 0 && confirm(
            answered
              ? "Retirer aussi les weekends qui ne font plus partie de la proposition ? Leurs réponses seront effacées. Annuler = les garder."
              : "Retirer aussi les weekends qui ne font plus partie de la proposition ? Annuler = les garder.",
          );
          run(() => admin("generateOptions", { birthday, replace }), "Weekends proposés");
        }}
      >
        <h2 className="text-xl font-extrabold">Weekends proposés</h2>
        <p className="text-sm text-soft">
          Donne ta date d'anniversaire, avec l'année de la fête. Le site propose tous les weekends des
          4 semaines avant et après, du vendredi au dimanche, plus les grands weekends avec un jour férié dans les 4 mois
          avant et après. Les invités voient cette explication au-dessus du sondage.
        </p>
        <div className="flex gap-2">
          <input type="date" name="birthday" className="field" defaultValue={data.settings.birthday} aria-label="Date d'anniversaire" required />
          <button className="btn shrink-0">{data.options.length ? "Recalculer" : "Proposer"}</button>
        </div>
      </form>

      <div className="panel space-y-3">
        <h2 className="text-xl font-extrabold">Date limite du sondage</h2>
        <p className="text-sm text-soft">Dernier jour pour répondre. Après, les réponses sont figées. Vide = pas de limite.</p>
        <div className="flex gap-2">
          <input type="date" className="field" defaultValue={data.settings.deadline} id="deadline" aria-label="Date limite" />
          <button type="button" className="btn shrink-0" onClick={() => run(() => admin("saveSettings", { deadline: (document.getElementById("deadline") as HTMLInputElement).value }), "Date limite enregistrée")}>
            Enregistrer
          </button>
        </div>
      </div>

      <ul className="space-y-2">
        {rows.map((r) => {
          const chosen = data.settings.chosenOption === r.o.id;
          return (
            <li key={r.o.id} className={`rounded-2xl bg-card p-4 ${chosen ? "ring-4 ring-cobalt" : ""}`}>
              <p className="font-bold">
                {formatRange(r.o.start, r.o.end)} {r.o.label && <span className="font-normal text-soft">({r.o.label})</span>}{" "}
                {best > 0 && r.score === best && <span className="rounded-full bg-sun px-2 py-0.5 text-xs">En tête</span>}
              </p>
              <p className="text-sm text-soft">
                {r.yes} dispos, {r.maybe} peut-être, {r.no} non. Score {r.score}.
                {essential.size > 0 && ` Indispensables : ${r.essYes}/${essential.size} dispos, ${r.essNo} non.`}
              </p>
              <div className="mt-2 flex gap-2 text-sm">
                <button type="button" className={chosen ? "btn-quiet" : "btn"} onClick={() => run(() => admin("saveSettings", { chosenOption: chosen ? "" : r.o.id }), chosen ? "Choix annulé, le sondage reprend" : "Date retenue : elle s'affiche chez tout le monde")}>
                  {chosen ? "Annuler ce choix" : "Retenir cette date"}
                </button>
                <button
                  type="button"
                  className="btn-quiet"
                  onClick={() => {
                    if (confirm("Supprimer ce weekend et toutes les réponses associées ?")) run(() => admin("deleteOption", { id: r.o.id }));
                  }}
                >
                  Supprimer
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <form
        className="panel space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => admin("addOption", { start, end, label }).then(() => { setStart(""); setEnd(""); setLabel(""); }), "Weekend ajouté");
        }}
      >
        <h2 className="text-xl font-extrabold">Ajouter un weekend à la main</h2>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm font-semibold">
            Premier jour
            <input type="date" className="field mt-1" value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold">
            Dernier jour
            <input type="date" className="field mt-1" value={end} onChange={(e) => setEnd(e.target.value)} required />
          </label>
        </div>
        <input className="field" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Précision (facultatif), ex. Pentecôte" aria-label="Précision" />
        <button className="btn">Ajouter ce weekend</button>
      </form>
    </div>
  );
}

function TagRow({ tag, count, run }: { tag: Tag; count: number; run: Ctx["run"] }) {
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-3">
      <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-12 rounded-lg" aria-label={`Couleur de ${tag.name}`} />
      <input className="field !w-auto flex-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} aria-label="Nom du groupe" />
      <span className="text-sm text-soft">{count} pers.</span>
      <button type="button" className="btn-quiet text-sm" disabled={name === tag.name && color === tag.color} onClick={() => run(() => admin("saveTag", { id: tag.id, name, color }), "Groupe enregistré")}>
        Enregistrer
      </button>
      <button
        type="button"
        className="text-sm font-semibold text-soft underline"
        onClick={() => {
          if (confirm(`Supprimer le groupe ${tag.name} ? Les ${count} personnes le perdent.`)) run(() => admin("deleteTag", { id: tag.id }));
        }}
      >
        Supprimer
      </button>
    </li>
  );
}

function Tags({ data, run }: Ctx) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3a2be8");
  return (
    <div className="space-y-5">
      <p className="text-soft">Les invités peuvent créer des groupes. Renomme, recolore ou supprime ici ceux qui font doublon.</p>
      <ul className="space-y-2">
        {data.tags.map((t) => (
          <TagRow key={t.id + t.name + t.color} tag={t} count={data.guests.filter((g) => g.tagIds.includes(t.id)).length} run={run} />
        ))}
      </ul>
      <form
        className="panel flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => admin("saveTag", { name, color }).then(() => setName("")), "Groupe créé");
        }}
      >
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-12 rounded-lg" aria-label="Couleur du nouveau groupe" />
        <input className="field !w-auto flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouveau groupe" maxLength={24} aria-label="Nom du nouveau groupe" />
        <button className="btn" disabled={name.trim().length < 2}>
          Créer le groupe
        </button>
      </form>
    </div>
  );
}

const PRESETS = [
  {
    name: "Rappel dispos",
    audience: "missing",
    subject: "{prenom}, il manque tes dispos",
    body: "Salut {prenom},\n\nIl me manque encore tes dispos pour le weekend de retrouvailles. Ça prend une minute, et même un « peut-être » m'aide :\n{lien}\n\nMerci !",
  },
  {
    name: "Date retenue",
    audience: "all",
    subject: "La date est fixée",
    body: "Salut {prenom},\n\nLe sondage a parlé : la date du weekend est fixée. Elle est affichée sur le site, bloque ton agenda :\n{lien}\n\nLa suite (lieu, infos pratiques) arrive bientôt.",
  },
  {
    name: "La carte est ouverte",
    audience: "all",
    subject: "Qui connaît qui ? La carte est ouverte",
    body: "Salut {prenom},\n\nNouveauté sur le site : dis qui tu connais parmi les invités, et découvre la carte de tous les liens entre nous.\n{lien}",
  },
];

// Nouvelles : publiées sur le site (page « Nouvelles », pastille sur le menu), et si on veut envoyées par mail.
function NewsEditor({ data, run }: Ctx) {
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [alsoMail, setAlsoMail] = useState(false);
  const withMail = data.guests.filter((g) => g.email && !g.removed).length;
  const reset = () => {
    setEditing(null);
    setTitle("");
    setBody("");
    setAlsoMail(false);
  };
  const publish = () => {
    const mail = alsoMail && !editing;
    if (mail && !confirm(`Publier et envoyer par mail à ${withMail} personnes ? On ne peut pas rattraper le mail.`)) return;
    run(
      async () => {
        await admin("saveNews", { id: editing, title, body });
        if (mail) {
          const res = await admin("sendMail", { subject: title, body: `${body}\n\nToutes les nouvelles sur le site : {lien}`, audience: "all" });
          if (res.failed?.length) throw new Error(`Publiée, mais ${res.failed.length} mail(s) en échec : ${res.failed.join(", ")}`);
        }
        reset();
      },
      editing ? "Nouvelle modifiée" : mail ? "Nouvelle publiée et envoyée par mail" : "Nouvelle publiée",
    );
  };
  return (
    <div className="space-y-5">
      <form
        className="panel space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          publish();
        }}
      >
        <h2 className="text-xl font-extrabold">{editing ? "Modifier la nouvelle" : "Publier une nouvelle"}</h2>
        <p className="text-sm text-soft">
          Elle s'affiche sur la page « Nouvelles » et en haut de l'accueil. Une pastille rose sur le menu prévient ceux qui ne l'ont pas
          encore lue : pas besoin d'avoir donné son mail.
        </p>
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre, ex. La date est choisie !" aria-label="Titre" maxLength={120} />
        <textarea className="field h-40" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Le texte. Une ligne vide sépare les paragraphes, les liens deviennent cliquables." aria-label="Texte" />
        {!editing && (
          <label className={`flex items-start gap-3 text-sm ${data.mailConfigured ? "" : "opacity-50"}`}>
            <input type="checkbox" className="mt-0.5 h-5 w-5" checked={alsoMail} disabled={!data.mailConfigured} onChange={(e) => setAlsoMail(e.target.checked)} />
            <span>
              Envoyer aussi par mail aux {withMail} personnes qui l'ont accepté
              {!data.mailConfigured && " (envoi de mails pas encore branché)"}
            </span>
          </label>
        )}
        <div className="flex flex-wrap gap-3">
          <button className="btn" disabled={!title.trim() || !body.trim()}>
            {editing ? "Enregistrer" : "Publier"}
          </button>
          {editing && (
            <button type="button" className="btn-quiet" onClick={reset}>
              Annuler
            </button>
          )}
        </div>
      </form>

      {data.news.length > 0 && (
        <div className="panel">
          <h2 className="text-xl font-extrabold">Déjà publiées</h2>
          <ul className="mt-3 space-y-4">
            {data.news.map((n) => (
              <li key={n.id}>
                <p className="text-sm text-soft">{DAY(n.at)}</p>
                <p className="font-semibold">{n.title}</p>
                <div className="mt-1 flex gap-4 text-sm">
                  <button type="button" className="link" onClick={() => { setEditing(n.id); setTitle(n.title); setBody(n.body); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    Modifier
                  </button>
                  <button type="button" className="link text-soft" onClick={() => confirm(`Supprimer « ${n.title} » ?`) && run(() => admin("deleteNews", { id: n.id }), "Nouvelle supprimée")}>
                    Supprimer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Mails(ctx: Ctx) {
  return (
    <div className="space-y-10">
      <NewsEditor {...ctx} />
      <MailOnly {...ctx} />
    </div>
  );
}

function MailOnly({ data, run }: Ctx) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState("all");
  const [testTo, setTestTo] = useState("");
  const [copied, setCopied] = useState(false);
  const withMail = data.guests.filter((g) => g.email && !g.removed);
  const send = (test: boolean) =>
    run(async () => {
      const res = await admin("sendMail", { subject, body, audience, testTo: test ? testTo : undefined });
      if (res.failed?.length) throw new Error(`${res.sent} envoyés, ${res.failed.length} en échec : ${res.failed.join(", ")}`);
    }, test ? "Mail de test envoyé" : "Mail envoyé");
  return (
    <div className="space-y-5">
      <div className="panel space-y-2">
        <p className="font-semibold">{withMail.length} personnes ont accepté de recevoir les mails.</p>
        <p className="text-sm text-soft">
          Pour écrire au groupe depuis ta propre messagerie, copie les adresses et colle-les en copie cachée (Cci).
        </p>
        <button type="button" className="btn-quiet" disabled={!withMail.length} onClick={() => copy(withMail.map((g) => g.email).join(", ")).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
          {copied ? "Adresses copiées" : "Copier les adresses"}
        </button>
      </div>

      <div className="panel space-y-3">
        <h2 className="text-xl font-extrabold">Mail seul, sans publier sur le site</h2>
        {!data.mailConfigured && (
          <p className="rounded-2xl bg-sun/40 p-3 text-sm font-semibold">
            L'envoi n'est pas encore branché : il manque les variables SMTP (voir le README). En attendant, utilise « Copier les adresses ».
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" className="btn-quiet text-sm" onClick={() => { setSubject(p.subject); setBody(p.body); setAudience(p.audience); }}>
              {p.name}
            </button>
          ))}
        </div>
        <label className="block text-sm font-semibold">
          Destinataires
          <select className="field mt-1" value={audience} onChange={(e) => setAudience(e.target.value)}>
            <option value="all">Tous ceux qui ont accepté les mails</option>
            <option value="missing">Ceux dont les dispos sont incomplètes</option>
            {data.tags.map((t) => (
              <option key={t.id} value={t.id}>
                Groupe {t.name}
              </option>
            ))}
          </select>
        </label>
        <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Objet" aria-label="Objet" />
        <textarea className="field h-48" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message" aria-label="Message" />
        <p className="text-sm text-soft">
          {"{prenom}"} et {"{lien}"} sont remplacés par le prénom et le lien perso de chacun. Le lien de désinscription est ajouté tout seul.
        </p>
        <div className="flex flex-wrap gap-2">
          <input className="field !w-auto flex-1" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Ton adresse, pour un test" aria-label="Adresse de test" />
          <button type="button" className="btn-quiet" disabled={!data.mailConfigured || !testTo || !subject || !body} onClick={() => send(true)}>
            Envoyer un test
          </button>
        </div>
        <button
          type="button"
          className="btn"
          disabled={!data.mailConfigured || !subject || !body}
          onClick={() => {
            if (confirm("Envoyer ce mail maintenant ? On ne peut pas le rattraper.")) send(false);
          }}
        >
          Envoyer le mail
        </button>
      </div>

      {data.mails.length > 0 && (
        <div className="panel">
          <h2 className="text-xl font-extrabold">Mails envoyés</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {data.mails.map((m) => (
              <li key={m.id}>
                {new Date(m.created_at).toLocaleDateString("fr-FR")} : « {m.subject} », {m.sent_count} envoyés
                {m.failed_count > 0 && `, ${m.failed_count} en échec`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Texts({ data, run }: Ctx) {
  const s = data.settings;
  const [form, setForm] = useState({ title: s.title, host: s.host, intro: s.intro, inviteTemplate: s.inviteTemplate, mapGateLinks: s.mapGateLinks });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <form
      className="panel space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => admin("saveSettings", form), "Textes enregistrés");
      }}
    >
      <label className="block text-sm font-semibold">
        Nom de l'événement
        <input className="field mt-1" value={form.title} onChange={set("title")} />
      </label>
      <label className="block text-sm font-semibold">
        Ton prénom (affiché comme organisateur)
        <input className="field mt-1" value={form.host} onChange={set("host")} />
      </label>
      <label className="block text-sm font-semibold">
        Présentation du projet (une ligne vide entre deux paragraphes)
        <textarea className="field mt-1 h-56" value={form.intro} onChange={set("intro")} />
      </label>
      <label className="block text-sm font-semibold">
        Message d'invitation ({"{prenom}"} et {"{lien}"} sont remplacés)
        <textarea className="field mt-1 h-36" value={form.inviteTemplate} onChange={set("inviteTemplate")} />
      </label>
      <label className="block text-sm font-semibold">
        Nombre de liens à déclarer pour débloquer la carte
        <input type="number" min={0} max={20} className="field mt-1" value={form.mapGateLinks} onChange={set("mapGateLinks")} />
      </label>
      <button className="btn">Enregistrer les textes</button>
    </form>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="mx-auto max-w-sm px-5 py-20"
      onSubmit={(e) => {
        e.preventDefault();
        admin("login", { code }).then(onDone, (err) => setError(err.message));
      }}
    >
      <h1 style={{ fontSize: "clamp(1.9rem, 8.5vw, 2.6rem)" }}>Espace organisateur</h1>
      <input className="field mt-6" type="password" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code" aria-label="Code organisateur" autoFocus />
      {error && <p className="mt-2 font-semibold text-pink">{error}</p>}
      <button className="btn mt-4 w-full">Entrer</button>
    </form>
  );
}

export default function AdminPage() {
  const { data, mutate, error } = useSWR<AdminState>("admin-state", () => admin("state"), { shouldRetryOnError: false });
  const [tab, setTab] = useState<(typeof TABS)[number]>("Invités");
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);

  if (error) return <Login onDone={() => mutate()} />;
  if (!data) return <div className="p-10 text-center text-soft">Chargement…</div>;

  const run: Ctx["run"] = async (fn, done) => {
    setNote(null);
    try {
      await fn();
      await mutate();
      if (done) setNote({ text: done, ok: true });
    } catch (e) {
      setNote({ text: (e as Error).message, ok: false });
    }
  };
  const ctx = { data, run };

  return (
    <main className="mx-auto max-w-3xl px-4 pb-20 pt-6">
      <div className="flex items-center justify-between gap-3">
        <h1 style={{ fontSize: "clamp(1.9rem, 6vw, 3rem)" }}>Espace organisateur</h1>
        <Link href="/" className="btn-quiet text-sm">
          Voir le site
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-5 gap-1 bg-card p-1" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setNote(null); }} className={`flex flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-bold sm:flex-row sm:gap-1.5 sm:text-sm ${tab === t ? "bg-cobalt text-on-cobalt" : "text-soft"}`}>
            <Icon name={TAB_ICON[t]} size={18} />
            {t}
          </button>
        ))}
      </div>
      {note && (
        <p role="status" className={`mt-4 rounded-2xl p-4 font-semibold ${note.ok ? "bg-mint/15" : "bg-pink/15"}`}>
          {note.text}
        </p>
      )}
      <div className="mt-5">
        {tab === "Invités" && <Guests {...ctx} />}
        {tab === "Dates" && <Dates {...ctx} />}
        {tab === "Groupes" && <Tags {...ctx} />}
        {tab === "Nouvelles" && <Mails {...ctx} />}
        {tab === "Textes" && <Texts {...ctx} />}
      </div>
    </main>
  );
}
