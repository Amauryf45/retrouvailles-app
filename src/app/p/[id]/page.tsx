"use client";
import { use } from "react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Avatar, TagDot } from "@/components/Avatar";
import { LinkControl } from "@/components/LinkControl";
import { fullName, linkMap, progressOf, shortName } from "@/lib/client";
import type { AppState, Guest } from "@/lib/types";

function People({ state, title, people }: { state: AppState; title: string; people: Guest[] }) {
  if (!people.length) return null;
  return (
    <section className="panel">
      <h2 className="text-xl font-extrabold">
        {title} ({people.length})
      </h2>
      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-4">
        {people.map((g) => (
          <li key={g.id}>
            <Link href={`/p/${g.id}`} className="flex items-center gap-2 font-semibold">
              <Avatar guest={g} tags={state.tags} size={36} />
              {g.id === state.me!.id ? "Toi" : shortName(g)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Person({ state, id, mutate }: { state: AppState; id: string; mutate: () => void }) {
  const guest = state.guests.find((g) => g.id === id);
  if (!guest) {
    return (
      <div>
        <h1 className="text-3xl font-extrabold">Cette fiche n'existe pas</h1>
        <Link href="/liens" className="btn mt-6">
          Retour à la liste
        </Link>
      </div>
    );
  }
  const isMe = id === state.me!.id;
  const theirs = linkMap(state, id);
  const mine = linkMap(state, state.me!.id);
  const byId = new Map(state.guests.map((g) => [g.id, g]));
  const pick = (level: string) =>
    [...theirs].filter(([, l]) => l === level).map(([other]) => byId.get(other)!).filter(Boolean).sort((a, b) => a.firstName.localeCompare(b.firstName));
  const common = [...theirs.keys()].filter((o) => mine.get(o) === "friend" && theirs.get(o) === "friend").map((o) => byId.get(o)!).filter(Boolean);
  const badges = progressOf(state, id).badges;

  return (
    <div className="space-y-12">
      <header className="flex flex-col items-center pt-4 text-center">
        <Avatar guest={guest} tags={state.tags} size={148} className="avatar" />
        <h1 className="mt-6">{fullName(guest)}</h1>
        {!guest.joined && <p className="mt-1 text-soft">N'a pas encore ouvert son invitation</p>}
        <ul className="mt-3 flex flex-wrap justify-center gap-2">
          {guest.tagIds.map((t) => {
            const tag = state.tags.find((x) => x.id === t);
            return tag ? (
              <li key={t}>
                <TagDot tag={tag} />
              </li>
            ) : null;
          })}
          {badges.map((b) => (
            <li key={b.name} title={b.hint} className="flex items-center gap-1.5 px-1 py-1 text-sm font-semibold text-sun">
              {b.name}
            </li>
          ))}
        </ul>
        <div className="mt-5">
          {isMe ? (
            <Link href="/profil" className="btn">
              Modifier mon profil
            </Link>
          ) : (
            <LinkControl otherId={id} level={mine.get(id) ?? null} mutate={mutate} />
          )}
        </div>
      </header>
      {!isMe && <People state={state} title="Vos amis en commun" people={common} />}
      <People state={state} title="Ses amis" people={pick("friend")} />
      <People state={state} title="Déjà croisés" people={pick("acq")} />
      {theirs.size === 0 && <p className="text-center text-soft">Aucun lien déclaré pour l'instant.</p>}
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Shell>{(state, mutate) => <Person state={state} id={id} mutate={mutate} />}</Shell>;
}
