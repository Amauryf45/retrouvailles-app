"use client";
import { useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Avatar } from "@/components/Avatar";
import { Segmented, type SegOption } from "@/components/Segmented";
import { Star } from "@/components/Star";
import { celebrate } from "@/lib/fx";
import { act, optimistic, formatDay, formatDayMonth, formatRange, linkMap, monthName, shortName, tally } from "@/lib/client";
import type { AppState, DateOption, Level, Status } from "@/lib/types";

const ANSWERS: SegOption<Status | null>[] = [
  { value: "yes", label: "Dispo", color: "var(--color-mint)", on: "var(--color-on-mint)" },
  { value: "maybe", label: "Peut-être", color: "var(--color-sun)", on: "var(--color-on-sun)" },
  { value: "no", label: "Pas dispo", color: "rgb(158 164 212 / 0.3)", on: "#eef0ff" },
];

function Names({ state, ids, links, label }: { state: AppState; ids: string[]; links: Map<string, Level>; label: string }) {
  if (!ids.length) return null;
  const rank = (id: string) => (id === state.me!.id ? 0 : links.get(id) === "friend" ? 1 : links.get(id) === "acq" ? 2 : 3);
  const people = ids
    .map((id) => state.guests.find((g) => g.id === id)!)
    .filter(Boolean)
    .sort((a, b) => rank(a.id) - rank(b.id) || a.firstName.localeCompare(b.firstName));
  return (
    <div>
      <p className="mb-2 text-sm text-soft">
        {label} ({ids.length})
      </p>
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {people.map((g) => (
          <li key={g.id}>
            <Link href={`/p/${g.id}`} className={`flex items-center gap-2 text-sm ${rank(g.id) <= 1 ? "font-semibold" : "text-soft"}`}>
              <Avatar guest={g} tags={state.tags} size={26} className="avatar" />
              {g.id === state.me!.id ? "Toi" : shortName(g)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Un weekend sur la ligne du temps : la date, ta réponse, et une étoile par personne qui a répondu.
function Weekend({ state, option, leading, index, mutate }: { state: AppState; option: DateOption; leading: boolean; index: number; mutate: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const t = tally(state, option.id);
  const mine = state.availabilities.find((a) => a.g === state.me!.id && a.o === option.id)?.s ?? null;
  const links = linkMap(state, state.me!.id);
  const friendsIn = t.yes.filter((id) => links.get(id) === "friend").length;
  const chosen = state.settings.chosenOption === option.id;
  const bday = state.settings.birthday;
  const isBirthday = !!bday && option.start <= bday && bday <= option.end;
  const dots = [
    ...t.yes.map((id) => ({ id, s: "yes" })),
    ...t.maybe.map((id) => ({ id, s: "maybe" })),
    ...t.no.map((id) => ({ id, s: "no" })),
  ];

  async function answer(s: Status | null, e: React.MouseEvent) {
    setError("");
    const next = mine === s ? null : s;
    if (next === "yes" || next === "maybe") celebrate(e, next);
    try {
      const me = state.me!.id;
      await optimistic(
        (s) => ({
          ...s,
          availabilities: [...s.availabilities.filter((a) => !(a.g === me && a.o === option.id)), ...(next ? [{ g: me, o: option.id, s: next }] : [])],
        }),
        () => act("availability", { optionId: option.id, status: next }),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <li className="rise relative pb-14" style={{ ["--i" as string]: Math.min(index + 2, 10) }}>
      <span data-lead={leading && !chosen} data-chosen={chosen} className="tl-node" aria-hidden>
        <Star className="h-full w-full" filled={leading || chosen} />
      </span>
      <h2 className="text-xl sm:text-2xl">{formatRange(option.start, option.end)}</h2>
      <div className="flex flex-wrap gap-x-4">
        {isBirthday && <span className="tag-line text-pink">Le weekend de l'anniversaire</span>}
        {option.label && <span className="tag-line">{option.label}</span>}
        {chosen ? <span className="tag-line text-mint">Date retenue</span> : leading && <span className="tag-line">En tête</span>}
      </div>

      <Segmented options={ANSWERS} value={mine} onChange={answer} label="Ta réponse" disabled={!state.settings.pollOpen} className="mt-5" />
      {error && <p className="mt-2 text-sm font-semibold text-pink">{error}</p>}

      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-5 block w-full text-left">
        <span className="dots" aria-hidden>
          {dots.map((d, i) => (
            <span key={d.id} className="dot" data-s={d.s} data-friend={links.get(d.id) === "friend" || d.id === state.me!.id} style={{ ["--i" as string]: i }} />
          ))}
        </span>
        <span className="mt-3 flex items-baseline justify-between gap-3 text-sm text-soft">
          <span>
            <b className="text-mint">{t.yes.length}</b> dispo{t.yes.length > 1 ? "s" : ""}, <b className="text-sun">{t.maybe.length}</b> peut-être
            {friendsIn > 0 && `, dont ${friendsIn} de tes amis`}
          </span>
          <span className="link shrink-0">{open ? "Masquer" : "Voir qui"}</span>
        </span>
      </button>
      {open && (
        <div className="page mt-5 space-y-5">
          {dots.length === 0 && <p className="text-sm text-soft">Personne n'a encore répondu pour ce weekend.</p>}
          <Names state={state} ids={t.yes} links={links} label="Dispo" />
          <Names state={state} ids={t.maybe} links={links} label="Peut-être" />
          <Names state={state} ids={t.no} links={links} label="Pas dispo" />
        </div>
      )}
    </li>
  );
}

function Dates({ state, mutate }: { state: AppState; mutate: () => void }) {
  const { settings } = state;
  const scores = state.options.map((o) => tally(state, o.id).score);
  const best = Math.max(0, ...scores);
  const long = state.options.filter((o) => o.label);
  const span = long.length > 1 ? `${monthName(long[0].start)} et ${monthName(long[long.length - 1].start)}` : "";
  return (
    <div>
      <h1>Quel weekend ?</h1>
      <p className="lead rise mt-6" style={{ ["--i" as string]: 0 }}>
        Trois jours, deux nuits. Réponds pour chaque weekend, même par un « peut-être ». Tu peux changer d'avis
        {settings.deadline ? ` jusqu'au ${formatDay(settings.deadline)}` : " tant que le sondage est ouvert"}.
      </p>
      {!settings.pollOpen && (
        <p className="mt-6 font-semibold text-sun">
          {settings.chosenOption ? "La date est choisie, le sondage est fermé." : "Le sondage est fermé. La date retenue arrive."}
        </p>
      )}
      {state.options.length > 0 && (
        <details className="panel rise mt-10" style={{ ["--i" as string]: 1 }}>
          <summary className="cursor-pointer font-semibold">Pourquoi ces dates ?</summary>
          <div className="mt-4 space-y-3 leading-relaxed text-soft">
            <p>
              <b className="text-ink">Autour de l'anniversaire{settings.birthday ? ` (${formatDayMonth(settings.birthday)})` : ""}</b> : tous les
              weekends des 4 semaines avant et après, du vendredi au dimanche.
            </p>
            {long.length > 0 && (
              <p>
                <b className="text-ink">Les grands weekends</b>
                {span && ` entre ${span}`} : un jour férié collé au weekend, donc trois jours sans poser de congé (ou un seul pour un
                pont). Leur nom est écrit en jaune.
              </p>
            )}
            <p>Réponds pour un maximum de weekends : ça augmente les chances d'en trouver un qui marche pour tout le monde.</p>
          </div>
        </details>
      )}
      <ol className="timeline mt-14">
        {state.options.map((o, i) => (
          <Weekend key={o.id} state={state} option={o} index={i} leading={best > 0 && scores[i] === best} mutate={mutate} />
        ))}
      </ol>
      {state.options.length === 0 && <p className="mt-6 text-soft">Les weekends candidats ne sont pas encore proposés.</p>}
    </div>
  );
}

export default function Page() {
  return <Shell>{(state, mutate) => <Dates state={state} mutate={mutate} />}</Shell>;
}
