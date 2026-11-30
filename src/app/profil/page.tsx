"use client";
import { useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { Avatar, TagDot } from "@/components/Avatar";
import { act, optimistic, withGuest } from "@/lib/client";
import type { AppState } from "@/lib/types";

// Recadre au carré et réduit à 320 px avant l'envoi : la photo pèse quelques dizaines de ko.
async function toSquareJpeg(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Impossible de lire cette image"));
      img.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    canvas
      .getContext("2d")!
      .drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 320, 320);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Profile({ state, mutate }: { state: AppState; mutate: () => void }) {
  const me = state.guests.find((g) => g.id === state.me!.id)!;
  const [firstName, setFirstName] = useState(me.firstName);
  const [lastName, setLastName] = useState(me.lastName);
  const [email, setEmail] = useState(state.me!.email);
  const [consent, setConsent] = useState(state.me!.consent);
  const [newTag, setNewTag] = useState("");
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState<"" | "photo" | "tag">("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function run(fn: () => Promise<unknown>, done?: string) {
    setNote(null);
    try {
      await fn();
      await mutate();
      if (done) setNote({ text: done, ok: true });
    } catch (e) {
      setNote({ text: (e as Error).message, ok: false });
    }
  }

  // Changements instantanés à l'écran : le serveur confirme ensuite (ou l'écran revient en arrière).
  async function instant(update: (s: AppState) => AppState, request: () => Promise<unknown>, done?: string) {
    setNote(null);
    try {
      await optimistic(update, request);
      if (done) setNote({ text: done, ok: true });
    } catch (e) {
      setNote({ text: (e as Error).message, ok: false });
    }
  }

  const toggleTag = (id: string) => {
    const tagIds = me.tagIds.includes(id) ? me.tagIds.filter((t) => t !== id) : [...me.tagIds, id];
    instant(
      (s) => withGuest(s, me.id, { tagIds }),
      () => act("profile", { firstName: me.firstName, lastName: me.lastName, tagIds }),
    );
  };

  return (
    <div className="space-y-14">
      <h1>Ton profil</h1>
      {note && (
        <p role="status" className={`page font-semibold ${note.ok ? "text-mint" : "text-pink"}`}>
          {note.text}
        </p>
      )}

      <section className="flex items-center gap-6">
        <Avatar guest={me} tags={state.tags} size={128} className="avatar" />
        <div className="space-y-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Choisir une photo"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setBusy("photo");
              run(async () => act("photo", { dataUrl: await toSquareJpeg(file) }), "Photo enregistrée").finally(() => setBusy(""));
            }}
          />
          <button type="button" className="btn" disabled={busy === "photo"} onClick={() => fileRef.current?.click()}>
            {busy === "photo" ? "Envoi de la photo…" : me.photoV ? "Changer la photo" : "Ajouter une photo"}
          </button>
          {me.photoV > 0 && (
            <button type="button" className="block text-sm font-semibold text-soft underline" onClick={() => instant((s) => withGuest(s, me.id, { photoV: 0 }), () => act("photo", { dataUrl: null }), "Photo retirée")}>
              Retirer la photo
            </button>
          )}
          <p className="text-sm text-soft">Une photo où on te reconnaît, c'est le but du jeu.</p>
        </div>
      </section>

      <section className="panel">
        <h2 className="text-2xl font-extrabold">Tes groupes</h2>
        <p className="mt-1 text-soft">D'où on se connaît. Coche tout ce qui s'applique, la couleur entoure ta photo.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {state.tags.map((t) => (
            <TagDot key={t.id} tag={t} active={me.tagIds.includes(t.id)} onClick={() => toggleTag(t.id)} />
          ))}
        </div>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTag.trim()) return;
            setBusy("tag");
            run(() => act("tag", { name: newTag }).then(() => setNewTag(""))).finally(() => setBusy(""));
          }}
        >
          <input className="field" placeholder="Il manque un groupe ? Crée-le" value={newTag} maxLength={24} onChange={(e) => setNewTag(e.target.value)} aria-label="Nom du nouveau groupe" />
          <button className="btn-quiet shrink-0" disabled={newTag.trim().length < 2 || busy === "tag"}>
            {busy === "tag" ? "Création…" : "Créer"}
          </button>
        </form>
      </section>

      <form
        className="panel space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          instant((s) => withGuest(s, me.id, { firstName: firstName.trim(), lastName: lastName.trim() }), () => act("profile", { firstName, lastName }), "Nom enregistré");
        }}
      >
        <h2 className="text-2xl font-extrabold">Ton nom</h2>
        <div className="grid grid-cols-2 gap-2">
          <input className="field" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Prénom" aria-label="Prénom" required maxLength={40} />
          <input className="field" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Nom" aria-label="Nom" maxLength={40} />
        </div>
        <button className="btn-quiet" disabled={firstName === me.firstName && lastName === me.lastName}>
          Enregistrer le nom
        </button>
      </form>

      <form
        className="panel space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          instant((s) => ({ ...s, me: { ...s.me!, email: consent ? email.trim() : "", consent: consent && !!email.trim() } }), () => act("contact", { email, consent }), consent && email ? "C'est noté, tu recevras les nouvelles par mail" : "Ton adresse est effacée, tu ne recevras pas de mail");
        }}
      >
        <h2 className="text-2xl font-extrabold">Les nouvelles par mail</h2>
        <p className="text-soft">
          Facultatif. {state.settings.host || "L'organisateur"} s'en sert uniquement pour les nouvelles de l'événement : la date
          retenue, le lieu, les infos pratiques.
        </p>
        <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ton@mail.fr" aria-label="Adresse mail" autoComplete="email" />
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-cobalt" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>J'accepte de recevoir les nouvelles de l'événement à cette adresse. Je peux me désinscrire à tout moment.</span>
        </label>
        <button className="btn-quiet">Enregistrer</button>
      </form>

      <section className="panel">
        <h2 className="text-2xl font-extrabold">Tes données</h2>
        <p className="mt-2 leading-relaxed text-soft">
          Ton nom, ta photo, tes groupes, tes liens et tes dispos sont visibles par les autres invités, et par personne
          d'autre. Ton adresse mail n'est visible que par {state.settings.host || "l'organisateur"}. Le site n'a ni pub ni
          traceur, et tu peux tout effacer quand tu veux.
        </p>
        {confirmLeave ? (
          <div className="page mt-5 border-l-2 border-pink pl-4">
            <p className="font-semibold">Ta photo, ton mail, tes groupes, tes liens et tes dispos seront effacés, et ton lien perso ne marchera plus.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="btn" style={{ background: "var(--color-pink)", color: "#fff" }} onClick={() => run(() => act("leave"))}>
                Supprimer mon profil
              </button>
              <button type="button" className="btn-quiet" onClick={() => setConfirmLeave(false)}>
                Annuler
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="mt-4 font-semibold text-soft underline" onClick={() => setConfirmLeave(true)}>
            Supprimer mon profil
          </button>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return <Shell>{(state, mutate) => <Profile state={state} mutate={mutate} />}</Shell>;
}
