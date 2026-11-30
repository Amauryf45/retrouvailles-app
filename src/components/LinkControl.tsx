"use client";
import { useState } from "react";
import { act, optimistic, withConnection } from "@/lib/client";
import { celebrate } from "@/lib/fx";
import type { Level } from "@/lib/types";
import { Segmented, type SegOption } from "./Segmented";

const CHOICES: SegOption<Level | null>[] = [
  { value: null, label: "Inconnu", color: "rgb(158 164 212 / 0.28)", on: "#eef0ff" },
  { value: "acq", label: "Déjà vu", color: "var(--color-sun)", on: "var(--color-on-sun)" },
  { value: "friend", label: "Ami", color: "var(--color-cobalt)", on: "#fff" },
];

// Réglage du lien entre moi et une autre personne. Le changement vaut pour les deux, sans validation.
// L'écran change tout de suite ; le serveur suit.
export function LinkControl({
  otherId,
  level,
  className = "",
  full = false,
}: {
  otherId: string;
  level: Level | null;
  mutate?: () => void;
  className?: string;
  full?: boolean; // toute la largeur disponible (jusqu'à une limite), pour les listes
}) {
  const [error, setError] = useState("");
  async function set(value: Level | null, e: React.MouseEvent) {
    if (value === level) return;
    if (value === "friend") celebrate(e, "friend");
    setError("");
    try {
      await optimistic(
        (s) => withConnection(s, s.me!.id, otherId, value),
        () => act("connection", { otherId, level: value }),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <div className={className}>
      <Segmented options={CHOICES} value={level} onChange={set} label="Votre lien" className={full ? "w-full max-w-sm" : "w-64 max-w-full"} />
      {error && <p className="mt-1 text-sm font-semibold text-pink">{error}</p>}
    </div>
  );
}
