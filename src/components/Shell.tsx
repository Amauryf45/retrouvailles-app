"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useState } from "react";
import { useApp } from "@/lib/client";
import { warp } from "@/lib/fx";
import type { AppState } from "@/lib/types";
import { Star } from "./Star";
import { Icon } from "./Icons";
import { unreadNews } from "@/lib/client";

const NAV = [
  { href: "/", label: "Accueil", hint: "le weekend" },
  { href: "/nouvelles", label: "Nouvelles", hint: "les infos" },
  { href: "/dates", label: "Dates", hint: "quel weekend" },
  { href: "/liens", label: "Liens", hint: "qui connais-tu" },
  { href: "/carte", label: "Carte", hint: "tout le monde" },
  { href: "/profil", label: "Profil", hint: "toi" },
];
// Décalage de chaque étoile : les cinq forment une constellation, pas une liste.
const OFFSET = [0, 12, 40, 14, 44, 22];

const isOn = (href: string, path: string) => (href === "/" ? path === "/" : path.startsWith(href));

function InvalidLinkNote() {
  const bad = useSearchParams().get("lien") === "invalide";
  if (!bad) return null;
  return <p className="mt-8 font-semibold text-pink">Ce lien ne correspond à aucune invitation. Vérifie que tu as copié le lien en entier.</p>;
}

// Couleur de chaque lettre le long du dégradé blanc, lavande, menthe.
const STOPS = [
  [255, 255, 255],
  [207, 198, 255],
  [143, 243, 214],
];
function shade(t: number) {
  const seg = t < 0.5 ? 0 : 1;
  const k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const [a, b] = [STOPS[seg], STOPS[seg + 1]];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(" ")})`;
}

function LetterTitle({ text }: { text: string }) {
  const words = text.split(" ");
  const total = text.replaceAll(" ", "").length;
  let n = 0;
  return (
    <h1 className="title-letters" aria-label={text}>
      {words.map((word, w) => (
        <span key={w} aria-hidden>
          <span className="inline-block whitespace-nowrap">
            {[...word].map((c) => {
              const i = n++;
              return (
                <span key={i} className="ch" style={{ ["--i" as string]: i, color: shade(i / Math.max(1, total - 1)) }}>
                  {c}
                </span>
              );
            })}
          </span>
          {w < words.length - 1 ? " " : null}
        </span>
      ))}
    </h1>
  );
}

function Welcome({ state }: { state: AppState }) {
  return (
    <main className="page mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <LetterTitle text={state.settings.title} />
      <div className="lead mt-10 space-y-5">
        {state.settings.intro.split(/\n\s*\n/).map((p, i) => (
          <p key={i} className="rise" style={{ ["--i" as string]: i + 2 }}>
            {p}
          </p>
        ))}
      </div>
      <div className="panel rise mt-12" style={{ ["--i" as string]: 6 }}>
        <p className="font-semibold">Pour participer, ouvre le lien perso que {state.settings.host || "l'organisateur"} t'a envoyé.</p>
        <p className="mt-2 text-soft">Il te reconnaît tout seul, sans mot de passe. Tu ne le retrouves pas ? Redemande-le.</p>
      </div>
      <Suspense>
        <InvalidLinkNote />
      </Suspense>
    </main>
  );
}

function Loading() {
  return (
    <main className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="Chargement">
      <Star className="loading-star" />
    </main>
  );
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <main className="page mx-auto max-w-xl px-6 py-20">
      <h1>Le site ne répond pas</h1>
      <p className="lead mt-6">Ça vient du serveur, pas de toi. Une nouvelle tentative part toute seule dans quelques secondes.</p>
      <button type="button" className="btn mt-8" onClick={retry}>
        Réessayer maintenant
      </button>
    </main>
  );
}

// Menu plein écran : les rubriques sont les étoiles d'une constellation qui se trace à l'ouverture.
function Menu({ path, isAdmin, unread, onClose }: { path: string; isAdmin: boolean; unread: number; onClose: () => void }) {
  const [d, setD] = useState("");
  // Les étoiles sont mesurées après rendu pour tracer les lignes entre elles.
  useLayoutEffect(() => {
    const pts = [...document.querySelectorAll(".menu .menu-star")].map((el) => {
      const r = el.getBoundingClientRect();
      return `${r.left + r.width / 2},${r.top + r.height / 2}`;
    });
    setD(`M${pts.join("L")}`);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="menu" role="dialog" aria-modal="true" aria-label="Menu">
      <svg className="menu-lines" aria-hidden>
        {d && <path d={d} pathLength={1} />}
      </svg>
      <nav>
        <ul>
          {NAV.map((n, i) => (
            <li key={n.href}>
              <Link
                href={n.href}
                onClick={onClose}
                aria-current={isOn(n.href, path) ? "page" : undefined}
                className="menu-item"
                style={{ ["--i" as string]: i, marginLeft: OFFSET[i] }}
                autoFocus={i === 0}
              >
                <Star className="menu-star" />
                {n.label}
                {n.href === "/nouvelles" && unread > 0 ? <span className="badge">{unread}</span> : <small>{n.hint}</small>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {isAdmin && (
        <Link href="/admin" onClick={onClose} className="link mt-10 self-start text-sm">
          Espace organisateur
        </Link>
      )}
    </div>
  );
}

let lastPath: string | null = null;

// Enveloppe commune : charge l'état, affiche l'accueil public si la personne n'est pas
// identifiée, sinon la page demandée et l'étoile du menu. bare : la page gère tout l'écran.
export function Shell({ children, bare = false }: { children: (state: AppState, mutate: () => void) => React.ReactNode; bare?: boolean }) {
  const { state, error, mutate } = useApp();
  const path = usePathname();
  const [open, setOpen] = useState(false);

  // Saut en vitesse lumière quand on change de page (pas au premier chargement).
  useEffect(() => {
    if (lastPath !== null && lastPath !== path) warp();
    lastPath = path;
  }, [path]);

  if (!state) return error ? <LoadError retry={() => mutate()} /> : <Loading />;
  if (!state.me) return <Welcome state={state} />;
  const current = NAV.find((n) => isOn(n.href, path));
  const unread = unreadNews(state);
  return (
    <>
      {bare ? (
        children(state, () => mutate())
      ) : (
        <main key={path} className="page mx-auto max-w-xl px-5 pb-40 pt-16">
          {children(state, () => mutate())}
        </main>
      )}
      {path !== "/" && !open && (
        <Link href="/" className="home-btn" aria-label="Retour à l'accueil">
          <Icon name="home" size={18} />
          <span>Accueil</span>
        </Link>
      )}
      {open && <Menu path={path} isAdmin={state.me.isAdmin} unread={unread} onClose={() => setOpen(false)} />}
      <button type="button" className="orb" aria-expanded={open} aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} onClick={() => setOpen(!open)}>
        <Star size={46} />
        {!open && current && <span className="orb-label">{current.label}</span>}
        {!open && unread > 0 && <span className="orb-dot" aria-label={`${unread} nouvelle${unread > 1 ? "s" : ""} à lire`} />}
      </button>
    </>
  );
}
