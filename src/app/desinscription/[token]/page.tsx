"use client";
import { use, useState } from "react";
import { act } from "@/lib/client";

// Un bouton plutôt qu'une désinscription à l'ouverture : certains logiciels de mail
// ouvrent les liens tout seuls pour les vérifier.
export default function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [status, setStatus] = useState<"idle" | "done" | string>("idle");
  return (
    <main className="page mx-auto max-w-xl px-6 py-20">
      <h1>Ne plus recevoir les mails</h1>
      {status === "done" ? (
        <p className="mt-4 text-lg">C'est fait. Ton adresse est effacée, tu ne recevras plus de mail. Ton lien perso marche toujours.</p>
      ) : (
        <>
          <p className="mt-4 text-lg">Ton adresse sera effacée. Tu gardes ton accès au site avec ton lien perso.</p>
          <button
            type="button"
            className="btn mt-6"
            onClick={() => act("unsubscribe", { token }).then(() => setStatus("done"), (e) => setStatus(e.message))}
          >
            Me désinscrire
          </button>
          {status !== "idle" && <p className="mt-4 font-semibold text-pink">{status}</p>}
        </>
      )}
    </main>
  );
}
