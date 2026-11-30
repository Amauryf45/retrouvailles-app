"use client";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Star } from "@/components/Star";
import { NewsText } from "@/components/NewsText";
import { act } from "@/lib/client";
import type { AppState } from "@/lib/types";

const DATE = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });

function News({ state, mutate }: { state: AppState; mutate: () => void }) {
  // Ce qui était déjà lu avant d'ouvrir la page : le reste est marqué « nouveau » pendant la visite.
  const [seenBefore] = useState(state.me!.newsSeenAt ?? "");
  useEffect(() => {
    if (state.news.some((n) => n.at > seenBefore)) act("seenNews").then(() => mutate(), () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <h1>Nouvelles</h1>
      <p className="lead rise mt-6" style={{ ["--i" as string]: 0 }}>
        Toutes les infos de l'organisation arrivent ici, même si tu n'as pas laissé ton mail. Une pastille rose sur l'étoile du
        menu te prévient quand il y a du neuf.
      </p>
      {state.news.length === 0 ? (
        <p className="rise mt-12 text-soft" style={{ ["--i" as string]: 1 }}>
          Rien pour l'instant. Les premières nouvelles arriveront ici.
        </p>
      ) : (
        <ol className="timeline mt-14">
          {state.news.map((n, i) => {
            const fresh = n.at > seenBefore;
            return (
              <li key={n.id} className="rise relative pb-14" style={{ ["--i" as string]: Math.min(i + 1, 8) }}>
                <span className="tl-node" data-lead={fresh} aria-hidden>
                  <Star className="h-full w-full" filled={fresh} />
                </span>
                <p className="text-sm text-soft">
                  {DATE.format(new Date(n.at))}
                  {fresh && <span className="ml-3 font-semibold text-pink">Nouveau</span>}
                </p>
                <h2 className="mt-2 text-xl">{n.title}</h2>
                <div className="mt-4">
                  <NewsText body={n.body} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export default function Page() {
  return <Shell>{(state, mutate) => <News state={state} mutate={mutate} />}</Shell>;
}
