"use client";
// Effets visuels déclenchés depuis n'importe quelle page, dessinés par le ciel (Sky.tsx).

// Gerbe d'étoiles à l'endroit d'un clic (réponse au sondage, nouvel ami).
export function celebrate(e: { clientX: number; clientY: number }, kind: "yes" | "maybe" | "friend" = "yes") {
  window.dispatchEvent(new CustomEvent("rv-celebrate", { detail: { x: e.clientX, y: e.clientY, kind } }));
}

// Saut en vitesse lumière : les étoiles filent depuis le centre, au changement de page.
export function warp() {
  window.dispatchEvent(new CustomEvent("rv-warp"));
}

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
