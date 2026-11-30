"use client";
// "Je ne connais pas 3 personnes" : une fenêtre pour proposer des invités à l'organisateur
// ou lui laisser un message. L'envoyer ouvre aussi la carte, pour que personne ne reste bloqué.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { act } from "@/lib/client";
import type { AppState } from "@/lib/types";

export function SuggestButton({ state, mutate, label, className = "" }: { state: AppState; mutate: () => void; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className || "link"} onClick={() => setOpen(true)}>
        {label ?? (state.me!.suggested ? "Proposer d'autres invités" : "Je ne connais pas 3 personnes")}
      </button>
      {/* Rendue directement dans <body> : sinon une section animée ou la barre de recherche collante passe par-dessus. */}
      {open && createPortal(<SuggestDialog state={state} mutate={mutate} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function SuggestDialog({ state, mutate, onClose }: { state: AppState; mutate: () => void; onClose: () => void }) {
  const host = state.settings.host || "l'organisateur";
  const hasTags = (state.guests.find((g) => g.id === state.me!.id)?.tagIds.length ?? 0) > 0;
  const [names, setNames] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatus("sending");
    try {
      await act("suggest", { names, message });
      setStatus("sent");
      mutate();
    } catch (err) {
      setError((err as Error).message);
      setStatus("idle");
    }
  }

  return (
    <div className="dialog-back" onClick={onClose}>
      <div className="dialog page" role="dialog" aria-modal="true" aria-labelledby="suggest-title" onClick={(e) => e.stopPropagation()}>
        {status === "sent" ? (
          <>
            <h2 id="suggest-title" className="text-2xl">
              Merci !
            </h2>
            <p className="lead mt-4">
              {host} a reçu ton message.{" "}
              {hasTags ? "En attendant, la carte est ouverte pour toi : tu y verras qui est qui." : "Choisis aussi tes groupes dans ton profil : la carte s'ouvrira."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={hasTags ? "/carte" : "/profil"} className="btn" onClick={onClose}>
                {hasTags ? "Voir la carte" : "Choisir mes groupes"}
              </Link>
              <button type="button" className="btn-quiet" onClick={onClose}>
                Fermer
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={send}>
            <h2 id="suggest-title" className="text-2xl">
              Tu connais peu de monde ici{"\u00a0"}?
            </h2>
            <p className="mt-4 leading-relaxed text-soft">
              Pas de souci, c'est aussi fait pour ça. Propose à {host} des personnes à inviter (ton ou ta partenaire, un ami qui
              connaît du monde…), ou laisse-lui simplement un message. Ça t'ouvre la carte.
            </p>
            <label className="mt-6 block text-sm font-semibold">
              Personnes à inviter, une par ligne
              <textarea className="field mt-2 h-28" value={names} onChange={(e) => setNames(e.target.value)} placeholder={"Prénom Nom\nPrénom Nom"} maxLength={2000} />
            </label>
            <label className="mt-5 block text-sm font-semibold">
              Un message pour {host} (facultatif)
              <textarea className="field mt-2 h-24" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Comment tu les connais, comment les joindre…" maxLength={2000} />
            </label>
            {error && <p className="mt-3 text-sm font-semibold text-pink">{error}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button className="btn" disabled={status === "sending" || (!names.trim() && !message.trim())}>
                {status === "sending" ? "Envoi…" : `Envoyer à ${host}`}
              </button>
              <button type="button" className="btn-quiet" onClick={onClose}>
                Annuler
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
