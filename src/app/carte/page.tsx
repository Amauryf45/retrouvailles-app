"use client";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { GraphMap } from "@/components/GraphMap";
import { SuggestButton } from "@/components/Suggest";
import { progressOf } from "@/lib/client";
import type { AppState } from "@/lib/types";

function MapPage({ state, mutate }: { state: AppState; mutate: () => void }) {
  const p = progressOf(state, state.me!.id);
  const friends = state.connections.filter((c) => c.level === "friend").length;
  if (!p.mapUnlocked && !state.me!.isAdmin) {
    const missing = Math.max(0, p.gate - p.links);
    return (
      <main className="page mx-auto max-w-xl px-5 pb-40 pt-16">
        <h1>La carte se mérite</h1>
        <p className="lead rise mt-6" style={{ ["--i" as string]: 0 }}>
          {state.guests.length} personnes et déjà {state.connections.length} liens tracés, dont {friends} amitiés. Pour la voir,
          place-toi dessus.
        </p>
        <ul className="rise mt-10 space-y-3" style={{ ["--i" as string]: 1 }}>
          {!p.hasTags && (
            <li>
              <Link href="/profil" className="btn w-full">
                Choisir tes groupes
              </Link>
            </li>
          )}
          {missing > 0 && (
            <li>
              <Link href="/liens" className="btn w-full">
                Déclarer encore {missing} lien{missing > 1 ? "s" : ""}
              </Link>
            </li>
          )}
          {missing > 0 && p.hasTags && (
            <li>
              <SuggestButton state={state} mutate={mutate} className="btn-quiet w-full" />
            </li>
          )}
        </ul>
      </main>
    );
  }
  return (
    <GraphMap
      state={state}
      mutate={mutate}
      header={
        <>
          <h1>La carte</h1>
          <p className="mt-3 text-sm text-soft">
            {state.guests.length} personnes, {state.connections.length} liens. Trait plein : amis. Pointillés : déjà vus.
          </p>
        </>
      }
    />
  );
}

export default function Page() {
  return <Shell bare>{(state, mutate) => <MapPage state={state} mutate={mutate} />}</Shell>;
}
