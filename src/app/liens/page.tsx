"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Avatar, TagDot } from "@/components/Avatar";
import { LinkControl } from "@/components/LinkControl";
import { SuggestButton } from "@/components/Suggest";
import { fullName, linkMap, progressOf } from "@/lib/client";
import type { AppState } from "@/lib/types";

function Links({ state, mutate }: { state: AppState; mutate: () => void }) {
  const meId = state.me!.id;
  const me = state.guests.find((g) => g.id === meId)!;
  const [search, setSearch] = useState("");
  const [tagId, setTagId] = useState<string | null>(null);
  const [onlyTodo, setOnlyTodo] = useState(false);
  const links = linkMap(state, meId);
  const p = progressOf(state, meId);

  // Ordre stable (il ne bouge pas quand on clique) : d'abord les gens de mes groupes, puis l'alphabet.
  const people = useMemo(() => {
    const mine = new Set(me.tagIds);
    const shared = (ids: string[]) => ids.filter((t) => mine.has(t)).length;
    return state.guests
      .filter((g) => g.id !== meId)
      .sort((a, b) => shared(b.tagIds) - shared(a.tagIds) || a.firstName.localeCompare(b.firstName));
  }, [state.guests, me.tagIds, meId]);

  const needle = search.trim().toLowerCase();
  const shown = people.filter(
    (g) =>
      (!needle || fullName(g).toLowerCase().includes(needle)) &&
      (!tagId || g.tagIds.includes(tagId)) &&
      (!onlyTodo || !links.has(g.id)),
  );
  const missing = Math.max(0, p.gate - p.links);

  return (
    <div>
      <h1 className="text-4xl font-extrabold">Qui connais-tu ?</h1>
      <p className="lead rise mt-6" style={{ ["--i" as string]: 0 }}>
        « Ami » : vous vous connaissez vraiment. « Déjà vu » : vous vous êtes croisés. Le lien apparaît aussi chez
        l'autre, qui peut le modifier.
      </p>
      <p className="rise mt-8 font-semibold" style={{ ["--i" as string]: 1 }}>
        <span className="display mr-2 text-3xl text-sun">{p.links}</span>
        lien{p.links > 1 ? "s" : ""} déclaré{p.links > 1 ? "s" : ""}.{" "}
        {missing > 0 ? (
          `Encore ${missing} pour débloquer la carte.`
        ) : (
          <Link href="/carte" className="link">
            Voir la carte
          </Link>
        )}
      </p>
      <p className="rise mt-3 text-sm" style={{ ["--i" as string]: 2 }}>
        <SuggestButton state={state} mutate={mutate} />
      </p>

      <div className="sticky top-0 z-10 -mx-5 mt-8 space-y-3 bg-paper px-5 pb-3 pt-3">
        {/* Sur téléphone, le bouton Accueil flotte en haut à droite : la recherche s'arrête avant lui. */}
        <input className="field max-lg:!w-[calc(100%-118px)]" type="search" placeholder="Chercher…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Chercher une personne" />
        {/* Une seule ligne qui défile sur le côté : la barre reste basse sur téléphone. */}
        <div className="-mx-5 flex items-center gap-2 overflow-x-auto px-5 pb-1 [&>*]:shrink-0">
          <span className="mr-1 text-sm text-soft">Filtrer :</span>
          <button type="button" className="chip shrink-0" aria-pressed={onlyTodo} onClick={() => setOnlyTodo(!onlyTodo)} style={onlyTodo ? { background: "var(--color-ink)", borderColor: "var(--color-ink)", color: "var(--color-paper)" } : { background: "var(--color-card)", borderColor: "var(--color-line)", color: "var(--color-soft)" }}>
            Pas encore classés
          </button>
          {state.tags.map((t) => (
            <TagDot key={t.id} tag={t} active={tagId === t.id} onClick={() => setTagId(tagId === t.id ? null : t.id)} />
          ))}
        </div>
      </div>

      <ul className="mt-4">
        {shown.map((g, i) => (
          <li key={g.id} className="rise py-4" style={{ ["--i" as string]: Math.min(i, 12) }}>
            <Link href={`/p/${g.id}`} className="flex min-w-0 items-center gap-3 transition hover:translate-x-1">
              <Avatar guest={g} tags={state.tags} size={44} className="avatar" />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{fullName(g)}</span>
                <span className="flex flex-wrap gap-x-3 text-xs font-semibold">
                  {g.tagIds.length === 0 && <span className="text-soft">Pas encore de groupe</span>}
                  {g.tagIds.map((t) => {
                    const tag = state.tags.find((x) => x.id === t);
                    return tag ? (
                      <span key={t} style={{ color: `color-mix(in srgb, ${tag.color} 70%, white)` }}>
                        {tag.name}
                      </span>
                    ) : null;
                  })}
                </span>
              </span>
            </Link>
            <LinkControl otherId={g.id} level={links.get(g.id) ?? null} mutate={mutate} className="mt-3" full />
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="mt-6 text-soft">Personne ne correspond à cette recherche.</p>}
    </div>
  );
}

export default function Page() {
  return <Shell>{(state, mutate) => <Links state={state} mutate={mutate} />}</Shell>;
}
