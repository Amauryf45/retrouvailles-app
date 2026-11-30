// Test de bout en bout sur un vrai serveur, avec une base vide en mémoire.
// Usage : npm run build && npm run smoke
import { Session, startServer } from "./lib.mjs";

const CODE = "code-de-test-123";
const server = await startServer(3411, CODE);
let passed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) passed++;
  else failures.push(`${name} ${detail}`);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " " + detail}`);
}

try {
  const anon = new Session(server.base);
  const admin = new Session(server.base);

  // Visiteur sans lien
  let r = await anon.get("/api/state");
  check("sans lien : aucun invité exposé", r.data.me === null && r.data.guests.length === 0 && r.data.options.length === 0);
  check("sans lien : texte du projet visible", r.data.settings.intro.length > 50);
  check("sans lien : action refusée", (await anon.do("connection", { otherId: "x", level: "friend" })).status === 401);
  check("sans lien : photo refusée", (await anon.get("/api/photo/00000000-0000-0000-0000-000000000000")).status === 401);
  check("en-tête noindex", (r.headers.get("x-robots-tag") ?? "").includes("noindex"));

  // Admin
  check("admin : refusé sans code", (await admin.admin("state")).status === 401);
  check("admin : mauvais code refusé", (await admin.admin("login", { code: "nope" })).status === 401);
  check("admin : bon code accepté", (await admin.admin("login", { code: CODE })).status === 200);
  r = await admin.admin("addGuests", { lines: "Alice Martin ; Lycée, Sport\nBob Durand ; Prépa\nChloé Petit ; Lycée, Club photo\nDavid" });
  check("admin : 4 invités ajoutés", r.data.added === 4);
  let st = (await admin.admin("state")).data;
  check("admin : groupe inconnu créé à l'import", st.tags.some((t) => t.name === "Club photo"));
  check("admin : aucun weekend tant que la date d'anniversaire manque", st.options.length === 0);
  check("weekends : date invalide refusée", (await admin.admin("generateOptions", { birthday: "15/07/2027" })).status === 400);
  r = await admin.admin("generateOptions", { birthday: "2027-07-15" });
  st = (await admin.admin("state")).data;
  const starts = st.options.map((o) => o.start);
  check("weekends : 8 autour de l'anniversaire + 5 grands weekends", r.data.added === 13 && st.options.length === 13);
  check("weekends : du vendredi au dimanche autour de l'anniversaire", ["2027-06-18", "2027-07-16", "2027-08-06"].every((d) => starts.includes(d)) && !starts.includes("2027-06-11") && !starts.includes("2027-08-13"));
  check("weekends : Pâques, Ascension, Pentecôte, Toussaint, 11 novembre", ["2027-03-27", "2027-05-07", "2027-05-15", "2027-10-30", "2027-11-12"].every((d) => starts.includes(d)));
  check("weekends : recalcul sans doublon", (await admin.admin("generateOptions", { birthday: "2027-07-15" })).data.added === 0);
  await admin.admin("addOption", { start: "2027-09-10", end: "2027-09-12", label: "" });
  r = await admin.admin("generateOptions", { birthday: "2027-07-15", replace: true });
  check("weekends : remplacer retire ceux hors proposition", r.data.removed === 1 && r.data.added === 0);
  st = (await admin.admin("state")).data;
  const g = Object.fromEntries(st.guests.map((x) => [x.firstName, x]));
  check("admin : invité sans groupe accepté", g.David.tagIds.length === 0);

  // Connexion par lien perso
  const alice = new Session(server.base);
  const bob = new Session(server.base);
  const chloe = new Session(server.base);
  r = await alice.get(`/i/${g.Alice.token}`);
  check("lien perso : redirige vers l'accueil", r.status === 307 && r.headers.get("location").endsWith("/"));
  await bob.get(`/i/${g.Bob.token}`);
  await chloe.get(`/i/${g.Chloé.token}`);
  r = await anon.get("/i/nimportequoi");
  check("lien invalide : signalé, pas de session", r.headers.get("location").includes("lien=invalide") && anon.cookies.size === 0);
  r = await alice.get("/api/state");
  check("lien perso : reconnue", r.data.me?.id === g.Alice.id && r.data.guests.length === 4);
  check("état : aucun jeton ni mail des autres", !r.text.includes(g.Bob.token) && !r.text.includes("unsub"));
  check("non-admin : pas d'accès admin", (await alice.admin("state")).status === 401);

  // Sondage
  const [o1, o2] = st.options;
  check("dispo : oui", (await alice.do("availability", { optionId: o1.id, status: "yes" })).status === 200);
  await alice.do("availability", { optionId: o2.id, status: "maybe" });
  await bob.do("availability", { optionId: o1.id, status: "no" });
  check("dispo : statut invalide refusé", (await bob.do("availability", { optionId: o1.id, status: "bof" })).status === 400);
  await alice.do("availability", { optionId: o1.id, status: "maybe" });
  r = await bob.get("/api/state");
  const mine = r.data.availabilities.filter((a) => a.g === g.Alice.id);
  check("dispo : modifiable, une réponse par weekend", mine.length === 2 && mine.find((a) => a.o === o1.id).s === "maybe");
  check("dispo : visible par les autres", r.data.availabilities.length === 3);
  check("badge premiers répondants", r.data.guests.find((x) => x.id === g.Alice.id).early === true);
  await alice.do("availability", { optionId: o2.id, status: null });
  r = await alice.get("/api/state");
  check("dispo : effaçable", r.data.availabilities.filter((a) => a.g === g.Alice.id).length === 1);

  // Liens
  check("lien : Alice déclare Bob ami", (await alice.do("connection", { otherId: g.Bob.id, level: "friend" })).status === 200);
  r = await bob.get("/api/state");
  check("lien : apparaît chez Bob sans validation", r.data.connections.length === 1 && r.data.connections[0].level === "friend");
  await bob.do("connection", { otherId: g.Alice.id, level: "acq" });
  r = await alice.get("/api/state");
  check("lien : Bob peut le modifier, toujours un seul lien", r.data.connections.length === 1 && r.data.connections[0].level === "acq");
  check("lien : pas avec soi-même", (await alice.do("connection", { otherId: g.Alice.id, level: "friend" })).status === 400);
  check("lien : niveau invalide refusé", (await alice.do("connection", { otherId: g.Bob.id, level: "bff" })).status === 400);
  await chloe.do("connection", { otherId: g.David.id, level: "friend" });
  // Chloé ne peut agir que sur ses propres liens : l'API ne prend que "l'autre", jamais une paire.
  await chloe.do("connection", { otherId: g.Alice.id, level: null });
  r = await alice.get("/api/state");
  check("lien : un tiers ne peut pas toucher au lien Alice-Bob", r.data.connections.some((c) => [c.a, c.b].includes(g.Alice.id) && [c.a, c.b].includes(g.Bob.id)));
  await alice.do("connection", { otherId: g.Bob.id, level: null });
  r = await alice.get("/api/state");
  check("lien : supprimable par l'un des deux", r.data.connections.length === 1);

  // Profil
  r = await bob.do("tag", { name: "Coloc" });
  check("groupe : créé par un invité et rattaché", r.status === 200 && r.data.id);
  check("groupe : pas de doublon à la casse près", (await alice.do("tag", { name: "coloc" })).data.id === r.data.id);
  const lycee = st.tags.find((t) => t.name === "Lycée").id;
  await bob.do("profile", { firstName: "Bobby", lastName: "Durand", tagIds: [lycee] });
  r = await alice.get("/api/state");
  const bobNow = r.data.guests.find((x) => x.id === g.Bob.id);
  check("profil : nom et groupes modifiés", bobNow.firstName === "Bobby" && bobNow.tagIds.length === 1 && bobNow.tagIds[0] === lycee);
  check("profil : prénom vide refusé", (await bob.do("profile", { firstName: " " })).status === 400);
  const jpeg = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  check("photo : enregistrée", (await bob.do("photo", { dataUrl: jpeg })).status === 200);
  check("photo : format refusé", (await bob.do("photo", { dataUrl: "data:text/html;base64,AAAA" })).status === 400);
  r = await alice.get(`/api/photo/${g.Bob.id}`);
  check("photo : servie aux invités", r.status === 200 && r.headers.get("content-type") === "image/jpeg");

  // Mail et consentement
  check("mail : adresse invalide refusée", (await alice.do("contact", { email: "pasunmail", consent: true })).status === 400);
  await alice.do("contact", { email: "alice@example.org", consent: true });
  await bob.do("contact", { email: "bob@example.org", consent: false });
  st = (await admin.admin("state")).data;
  const byId = Object.fromEntries(st.guests.map((x) => [x.id, x]));
  check("mail : gardé seulement avec accord", byId[g.Alice.id].email === "alice@example.org" && byId[g.Bob.id].email === null);
  r = await bob.get("/api/state");
  check("mail : invisible pour les autres invités", !r.text.includes("alice@example.org"));
  check("mail : envoi refusé tant que le SMTP n'est pas réglé", (await admin.admin("sendMail", { subject: "s", body: "b", audience: "all" })).status === 409);
  check("désinscription : jeton inconnu refusé", (await anon.do("unsubscribe", { token: "faux" })).status === 404);

  // Date limite et date retenue
  await admin.admin("saveSettings", { deadline: "2020-01-01" });
  check("sondage fermé après la date limite", (await alice.do("availability", { optionId: o1.id, status: "yes" })).status === 409);
  await admin.admin("saveSettings", { deadline: "" });
  check("sondage rouvert sans date limite", (await alice.do("availability", { optionId: o1.id, status: "yes" })).status === 200);
  await admin.admin("saveSettings", { chosenOption: o1.id });
  r = await alice.get("/api/state");
  check("date retenue : affichée et sondage fermé", r.data.settings.chosenOption === o1.id && r.data.settings.pollOpen === false);
  check("date retenue : réponses figées", (await alice.do("availability", { optionId: o2.id, status: "yes" })).status === 409);
  await admin.admin("saveSettings", { chosenOption: "" });

  // Suppression de profil
  await chloe.do("contact", { email: "chloe@example.org", consent: true });
  check("suppression : acceptée", (await chloe.do("leave")).status === 200);
  r = await alice.get("/api/state");
  check("suppression : disparue pour les autres, liens compris", !r.data.guests.some((x) => x.id === g.Chloé.id) && r.data.connections.length === 0);
  check("suppression : lien perso désactivé", (await chloe.get(`/i/${g.Chloé.token}`)).headers.get("location").includes("invalide"));
  st = (await admin.admin("state")).data;
  const gone = st.guests.find((x) => x.id === g.Chloé.id);
  check("suppression : mail et photo effacés côté organisateur", gone.removed && gone.email === null && gone.links === 0);

  // Pages
  for (const path of ["/", "/dates", "/liens", "/carte", "/profil", "/admin", `/p/${g.Bob.id}`, "/desinscription/abc"]) {
    check(`page ${path} répond`, (await alice.get(path)).status === 200);
  }

  // Nouvelles : publiées par l'organisateur, lues sur le site, pastille "non lu"
  check("nouvelles : publication sans titre refusée", (await admin.admin("saveNews", { title: "", body: "x" })).status === 400);
  check("nouvelles : publiée", (await admin.admin("saveNews", { title: "La date est choisie", body: "Rendez-vous en juillet.\n\nPlus d'infos : https://example.org" })).status === 200);
  r = await alice.get("/api/state");
  const news = r.data.news;
  check("nouvelles : visibles par les invités", news.length === 1 && news[0].title === "La date est choisie");
  check("nouvelles : non lue au départ", !r.data.me.newsSeenAt || news[0].at > r.data.me.newsSeenAt);
  await alice.do("seenNews");
  r = await alice.get("/api/state");
  check("nouvelles : marquée comme lue", r.data.me.newsSeenAt && news[0].at <= r.data.me.newsSeenAt);
  check("nouvelles : rien sans lien perso", (await anon.get("/api/state")).data.news.length === 0);
  await admin.admin("saveNews", { id: news[0].id, title: "La date est fixée", body: "Rendez-vous en juillet." });
  check("nouvelles : modifiée", (await alice.get("/api/state")).data.news[0].title === "La date est fixée");
  await admin.admin("deleteNews", { id: news[0].id });
  check("nouvelles : supprimée", (await alice.get("/api/state")).data.news.length === 0);
  check("page /nouvelles répond", (await alice.get("/nouvelles")).status === 200);

  // "Je ne connais pas 3 personnes" : proposer des invités ouvre la carte
  check("propositions : message vide refusé", (await bob.do("suggest", { names: " ", message: "" })).status === 400);
  check("propositions : envoyées", (await bob.do("suggest", { names: "Zoé Martin\nYann Petit", message: "Mes colocs" })).status === 200);
  check("propositions : reconnues pour la carte", (await bob.get("/api/state")).data.me.suggested === true);
  st = (await admin.admin("state")).data;
  const sug = st.suggestions[0];
  check("propositions : visibles par l'organisateur", sug && sug.names.includes("Yann Petit") && sug.from.startsWith("Bob") && !sug.handled);
  await admin.admin("handleSuggestion", { id: sug.id, handled: true });
  check("propositions : marquées comme traitées", (await admin.admin("state")).data.suggestions[0].handled === true);

  // Lien d'un autre invité ouvert sur un appareil déjà connecté : confirmation demandée
  r = await alice.get(`/i/${g.Bob.token}`);
  check("lien d'un autre : confirmation demandée", (r.headers.get("location") ?? "").includes(`/i/${g.Bob.token}/confirmer`));
  check("lien d'un autre : session inchangée", (await alice.get("/api/state")).data.me.id === g.Alice.id);
  r = await alice.get(`/i/${g.Bob.token}/confirmer`);
  check("confirmation : nomme les deux personnes", r.status === 200 && r.text.includes("Bob") && r.text.includes("Alice"));
  const switchTo = (origin) =>
    fetch(server.base + "/api/switch", {
      method: "POST",
      redirect: "manual",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: [...alice.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(origin ? { Origin: origin } : {}),
      },
      body: `token=${encodeURIComponent(g.Bob.token)}`,
    });
  check("bascule : refusée depuis un autre site", (await switchTo("https://ailleurs.example")).status === 403);
  check("bascule : refusée sans origine", (await switchTo(null)).status === 403);
  const ok = await switchTo(server.base);
  check("bascule : acceptée depuis le site", ok.status === 303 && ok.headers.getSetCookie().some((c) => c.includes(g.Bob.token)));

  // Verrou de l'espace organisateur. En dernier, puisque l'espace reste ensuite fermé 15 minutes.
  const loginFrom = (ip, code) =>
    fetch(server.base + "/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-real-ip": ip },
      body: JSON.stringify({ code }),
    }).then((res) => res.status);
  const burst = await Promise.all(Array.from({ length: 13 }, () => loginFrom("10.0.0.1", "mauvais-code-123")));
  check("verrou : rafale depuis une adresse bloquée", burst.filter((s) => s === 429).length >= 2 && burst.every((s) => s === 401 || s === 429));
  check("verrou : l'adresse bloquée est refusée même avec le bon code", (await loginFrom("10.0.0.1", CODE)) === 429);
  check("verrou : une autre adresse entre toujours", (await loginFrom("10.0.0.2", CODE)) === 200);
  // Attaque répartie : 5 adresses x 10 essais dépassent le plafond commun de 50.
  await Promise.all(["10.0.1.1", "10.0.1.2", "10.0.1.3", "10.0.1.4", "10.0.1.5"].flatMap((ip) => Array.from({ length: 10 }, () => loginFrom(ip, "mauvais-code-123"))));
  check("verrou : au-delà de 50 échecs, tout le monde est bloqué", (await loginFrom("10.0.0.3", CODE)) === 429);
} catch (e) {
  failures.push("exception : " + (e.stack ?? e));
  console.log(server.log());
} finally {
  server.stop();
}

console.log(`\n${passed} vérifications réussies, ${failures.length} en échec`);
if (failures.length) {
  console.log(failures.join("\n"));
  process.exit(1);
}
