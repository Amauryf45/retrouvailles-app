"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Avatar } from "@/components/Avatar";
import { Star } from "@/components/Star";
import { reducedMotion } from "@/lib/fx";
import { daysUntil, formatDay, formatRange, linkMap, progressOf, shortName, tally, unreadNews } from "@/lib/client";
import type { AppState } from "@/lib/types";

// Le grand chiffre compte jusqu'à sa valeur à l'arrivée sur la page.
function useCountUp(target: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return setN(target);
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1300);
      setN(Math.round(target * (1 - (1 - p) ** 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return n;
}

const rise = (i: number) => ({ ["--i" as string]: i });

// Chevron au bout d'une ligne cliquable : on voit tout de suite qu'elle mène quelque part.
function Chevron() {
  return (
    <svg className="chevron ml-auto h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />
    </svg>
  );
}

function Step({ done, href, title, detail }: { done: boolean; href: string; title: string; detail: string }) {
  return (
    <Link href={href} className="step" data-done={done}>
      <Star className="step-star" filled={done} />
      <span className="min-w-0">
        <span className="block text-lg font-semibold">{title}</span>
        <span className="block text-sm text-soft">{detail}</span>
      </span>
      <Chevron />
    </Link>
  );
}

function Home({ state }: { state: AppState }) {
  const me = state.guests.find((g) => g.id === state.me!.id)!;
  const p = progressOf(state, me.id);
  const { settings } = state;
  const chosen = state.options.find((o) => o.id === settings.chosenOption);
  const answered = new Set(state.availabilities.map((a) => a.g)).size;
  const total = state.guests.length;
  const shown = useCountUp(answered);
  const leader = [...state.options].map((o) => ({ o, t: tally(state, o.id) })).sort((a, b) => b.t.score - a.t.score)[0];
  const top = state.guests
    .map((g) => ({ g, n: linkMap(state, g.id).size }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);
  const left = settings.deadline ? daysUntil(settings.deadline) : null;
  const latest = state.news[0];
  const fresh = unreadNews(state) > 0;
  const linksDone = p.links >= p.gate || state.me!.suggested;

  return (
    <div>
      <header className="flex items-center gap-4">
        <Avatar guest={me} tags={state.tags} size={56} className="avatar" />
        <p className="text-soft">{settings.title}</p>
      </header>
      <h1 className="mt-6">Salut {me.firstName}</h1>

      {latest && (
        <Link href="/nouvelles" className="step rise mt-8 border-l-2 border-pink !py-2 pl-4" style={rise(1)}>
          <span className="min-w-0">
            <span className={`block text-sm font-semibold ${fresh ? "text-pink" : "text-soft"}`}>{fresh ? "Nouveau" : "Dernière nouvelle"}</span>
            <span className="block truncate text-lg font-semibold">{latest.title}</span>
          </span>
          <Chevron />
        </Link>
      )}

      {chosen ? (
        <section className="rise mt-14" style={rise(1)}>
          <p className="text-soft">La date est fixée</p>
          <p className="display mt-3 text-4xl font-bold leading-tight text-sun">{formatRange(chosen.start, chosen.end)}</p>
          <p className="lead mt-4">Bloque ton weekend. La suite arrive bientôt.</p>
        </section>
      ) : (
        <section className="rise mt-12" style={rise(1)}>
          <p className="giant" aria-label={`${answered} personnes ont répondu`}>
            {shown}
          </p>
          <p className="lead mt-1">sur {total} ont donné leurs dispos</p>
          <div className="comet-track mt-7">
            <div className="comet" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} />
          </div>
          <p className="mt-5 text-soft">
            {left === null
              ? "Réponds dès que tu peux, ça aide à choisir."
              : left > 1
                ? `Il reste ${left} jours pour répondre (jusqu'au ${formatDay(settings.deadline)}).`
                : left === 1
                  ? "Dernier jour demain pour répondre."
                  : left === 0
                    ? "C'est le dernier jour pour répondre."
                    : "Le sondage est fermé, la date arrive."}
          </p>
          {leader && leader.t.score > 0 && (
            <p className="mt-2">
              En tête pour l'instant : <b className="text-sun">{formatRange(leader.o.start, leader.o.end)}</b>
            </p>
          )}
        </section>
      )}

      <section className="panel rise mt-16" style={rise(2)}>
        <div className="flex items-baseline justify-between">
          <h2>Ta fiche</h2>
          <span className="display text-3xl font-bold text-sun">{p.percent}%</span>
        </div>
        <div className="steps mt-3">
          <Step
            done={p.totalOptions > 0 && p.answered >= p.totalOptions}
            href="/dates"
            title="Donner tes dispos"
            detail={`${p.answered} weekend${p.answered > 1 ? "s" : ""} sur ${p.totalOptions} renseigné${p.answered > 1 ? "s" : ""}`}
          />
          <Step
            done={p.hasPhoto && p.hasTags}
            href="/profil"
            title="Compléter ton profil"
            detail={p.hasPhoto && p.hasTags ? "Photo et groupes en place" : !p.hasPhoto && !p.hasTags ? "Ajoute une photo et tes groupes" : p.hasPhoto ? "Il manque tes groupes" : "Il manque ta photo"}
          />
          <Step
            done={linksDone}
            href="/liens"
            title="Dire qui tu connais"
            detail={
              p.links >= p.gate
                ? `${p.links} liens déclarés`
                : linksDone
                  ? "Merci pour tes propositions, la carte est ouverte"
                  : `${p.links} sur ${p.gate} liens pour débloquer la carte`
            }
          />
        </div>
        {p.badges.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
            {p.badges.map((b) => (
              <li key={b.name} title={b.hint} className="flex items-center gap-2 text-sm font-semibold text-sun">
                <Star size={11} />
                {b.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      {top.length > 0 && (
        <section className="panel rise mt-14" style={rise(3)}>
          <h2>Ceux qui connaissent tout le monde</h2>
          <ol className="mt-5 space-y-4">
            {top.map(({ g, n }, i) => (
              <li key={g.id}>
                <Link href={`/p/${g.id}`} className="flex items-center gap-4 transition hover:translate-x-2">
                  <span className="display w-7 text-2xl font-bold text-soft">{i + 1}</span>
                  <Avatar guest={g} tags={state.tags} size={44} className="avatar" />
                  <span className="flex-1 font-semibold">{shortName(g)}</span>
                  <span className="text-sm text-soft">{n} liens</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="panel rise mt-14" style={rise(4)}>
        <h2>Le projet</h2>
        <div className="lead mt-4 space-y-4">
          {settings.intro.split(/\n\s*\n/).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      </section>

      {state.me!.isAdmin && (
        <Link href="/admin" className="link mt-12 inline-block">
          Ouvrir l'espace organisateur
        </Link>
      )}
    </div>
  );
}

export default function Page() {
  return <Shell>{(state) => <Home state={state} />}</Shell>;
}
