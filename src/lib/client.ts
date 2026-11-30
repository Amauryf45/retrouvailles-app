"use client";
import useSWR, { mutate as globalMutate } from "swr";
import type { AppState, Guest, Level, Status } from "./types";

// Une réponse en erreur doit lever une exception : sinon la page reste sur "Chargement" sans fin.
const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Erreur ${res.status}`);
  return res.json();
};

export function useApp() {
  const { data, error, mutate, isLoading } = useSWR<AppState>("/api/state", fetcher, {
    refreshInterval: 20000,
    revalidateOnFocus: true,
    errorRetryInterval: 3000,
  });
  return { state: data, error: error as Error | undefined, mutate, isLoading };
}

// Mise à jour immédiate de l'écran, avant la réponse du serveur. Si le serveur refuse,
// l'écran revient en arrière et l'erreur remonte ; sinon on recharge l'état réel.
export async function optimistic(update: (s: AppState) => AppState, request: () => Promise<unknown>) {
  await globalMutate<AppState>(
    "/api/state",
    async () => {
      await request();
      return undefined;
    },
    { optimisticData: (cur) => (cur ? update(cur) : (cur as unknown as AppState)), rollbackOnError: true, populateCache: false, revalidate: true },
  );
}

// Remplace le lien entre deux personnes (null = plus de lien), une ligne par paire.
export function withConnection(s: AppState, me: string, other: string, level: Level | null): AppState {
  const [a, b] = me < other ? [me, other] : [other, me];
  const rest = s.connections.filter((c) => !(c.a === a && c.b === b));
  return { ...s, connections: level ? [...rest, { a, b, level }] : rest };
}

export function withGuest(s: AppState, id: string, patch: Partial<Guest>): AppState {
  return { ...s, guests: s.guests.map((g) => (g.id === id ? { ...g, ...patch } : g)) };
}

export async function post(path: string, body: unknown = {}): Promise<any> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Ça n'a pas marché, réessaie");
  return data;
}

export const act = (action: string, body: unknown = {}) => post(`/api/do/${action}`, body);
export const admin = (action: string, body: unknown = {}) => post(`/api/admin/${action}`, body);

export function shortName(g: Guest): string {
  return g.lastName ? `${g.firstName} ${g.lastName[0].toUpperCase()}.` : g.firstName;
}
export function fullName(g: Guest): string {
  return `${g.firstName} ${g.lastName}`.trim();
}

// Niveau du lien entre deux personnes (null = ne se connaissent pas).
export function linkMap(state: AppState, id: string): Map<string, Level> {
  const m = new Map<string, Level>();
  for (const c of state.connections) {
    if (c.a === id) m.set(c.b, c.level);
    else if (c.b === id) m.set(c.a, c.level);
  }
  return m;
}

export type Progress = {
  answered: number;
  totalOptions: number;
  hasPhoto: boolean;
  hasTags: boolean;
  links: number;
  gate: number;
  percent: number;
  mapUnlocked: boolean;
  badges: { name: string; hint: string }[];
};

// Nouvelles publiées depuis la dernière visite de la page des nouvelles.
export function unreadNews(state: AppState): number {
  const seen = state.me?.newsSeenAt ?? "";
  return state.news.filter((n) => n.at > seen).length;
}

export function progressOf(state: AppState, id: string): Progress {
  const g = state.guests.find((x) => x.id === id);
  const answered = state.availabilities.filter((a) => a.g === id).length;
  const totalOptions = state.options.length;
  const links = linkMap(state, id);
  const gate = state.settings.mapGateLinks;
  const hasPhoto = !!g && g.photoV > 0;
  const hasTags = !!g && g.tagIds.length > 0;
  const parts = [
    totalOptions ? answered / totalOptions : 1,
    hasPhoto ? 1 : 0,
    hasTags ? 1 : 0,
    gate ? Math.min(1, links.size / gate) : 1,
  ];
  const percent = Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
  const byId = new Map(state.guests.map((x) => [x.id, x]));
  const reached = new Set<string>();
  for (const other of links.keys()) for (const t of byId.get(other)?.tagIds ?? []) reached.add(t);
  const badges: Progress["badges"] = [];
  if (g?.early) badges.push({ name: "Sur les starting-blocks", hint: "Parmi les 10 premiers à répondre" });
  if (percent === 100) badges.push({ name: "Fiche au carré", hint: "Profil rempli à 100 %" });
  if (links.size >= 10) badges.push({ name: "Carnet d'adresses", hint: "10 liens ou plus" });
  if (reached.size >= 4) badges.push({ name: "Passerelle", hint: "Des liens dans 4 groupes différents" });
  return {
    answered,
    totalOptions,
    hasPhoto,
    hasTags,
    links: links.size,
    gate,
    percent,
    // Proposer des invités à l'organisateur ouvre aussi la carte : personne ne reste bloqué.
    mapUnlocked: hasTags && (links.size >= gate || (id === state.me?.id && state.me.suggested)),
    badges,
  };
}

const DAY = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
const LONG = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const toDate = (iso: string) => new Date(iso + "T00:00:00Z");

// "sam. 27 au lun. 29 mars 2027"
export function formatRange(start: string, end: string): string {
  const a = toDate(start);
  const b = toDate(end);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const year = b.getUTCFullYear();
  return `${(sameMonth ? DAY : DAY_MONTH).format(a)} au ${DAY_MONTH.format(b)} ${year}`;
}
export function formatDay(iso: string): string {
  return LONG.format(toDate(iso));
}
export function formatDayMonth(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(toDate(iso));
}
export function monthName(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(toDate(iso));
}
export function daysUntil(iso: string): number {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  return Math.round((toDate(iso).getTime() - toDate(today).getTime()) / 86400000);
}

export const STATUS_LABEL: Record<Status, string> = { yes: "Dispo", maybe: "Peut-être", no: "Pas dispo" };

// Score d'un weekend : un "dispo" vaut 1, un "peut-être" vaut un demi.
export function tally(state: AppState, optionId: string) {
  const out = { yes: [] as string[], maybe: [] as string[], no: [] as string[] };
  for (const a of state.availabilities) if (a.o === optionId) out[a.s].push(a.g);
  return { ...out, score: out.yes.length + out.maybe.length / 2 };
}
