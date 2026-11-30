import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { q1 } from "@/lib/db";
import { GUEST_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Name = { first_name: string; last_name: string };
const nameOf = (token: string) =>
  q1<Name>("select first_name, last_name from guests where token = $1 and removed_at is null", [token]);

// Cet appareil est déjà connecté avec une autre invitation : on demande avant de changer.
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const target = await nameOf(token);
  if (!target) redirect("/?lien=invalide");
  const currentToken = (await cookies()).get(GUEST_COOKIE)?.value;
  const current = currentToken ? await nameOf(currentToken) : null;

  return (
    <main className="page mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <h1>Changer d'invitation ?</h1>
      <p className="lead mt-8">
        {current ? (
          <>
            Sur cet appareil, tu es connecté·e en tant que <b className="text-ink">{current.first_name}</b>.{" "}
          </>
        ) : null}
        Ce lien est l'invitation de{" "}
        <b className="text-ink">
          {target.first_name} {target.last_name}
        </b>
        .
      </p>
      <p className="mt-4 text-soft">Chaque lien est personnel. Ouvre celui-ci seulement si c'est vraiment le tien.</p>
      <form method="post" action="/api/switch" className="mt-10 flex flex-wrap gap-3">
        <input type="hidden" name="token" value={token} />
        <button className="btn">Ouvrir l'invitation de {target.first_name}</button>
        {current && (
          <a href="/" className="btn-quiet">
            Rester {current.first_name}
          </a>
        )}
      </form>
    </main>
  );
}
