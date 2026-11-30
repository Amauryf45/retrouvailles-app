// Remplit un serveur de DÉMO avec de faux invités, pour voir le site vivant.
// Ne jamais lancer sur la vraie base. Usage : BASE=http://localhost:3000 ADMIN_CODE=... npm run seed
import { Session } from "./lib.mjs";

const base = process.env.BASE ?? "http://localhost:3000";
const count = Math.min(40, Number(process.env.COUNT ?? 40)); // 40 prénoms distincts au plus
// Date d'anniversaire de démo, à remplacer par la vraie dans /admin.
const birthday = process.env.BIRTHDAY ?? "2027-07-15";
let seed = 42;
const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = (list) => list[Math.floor(rand() * list.length)];

const FIRST = ["Camille", "Léo", "Inès", "Hugo", "Jade", "Louis", "Emma", "Nathan", "Chloé", "Théo", "Manon", "Lucas", "Sarah", "Jules", "Léa", "Adam", "Zoé", "Paul", "Lina", "Tom", "Anna", "Noah", "Eva", "Maël", "Rose", "Sacha", "Nina", "Axel", "Lou", "Yanis", "Alice", "Rayan", "Mila", "Victor", "Clara", "Simon", "Agathe", "Malo", "Julia", "Oscar"];
const LAST = ["Martin", "Bernard", "Dubois", "Thomas", "Robert", "Richard", "Petit", "Durand", "Leroy", "Moreau", "Simon", "Laurent", "Lefebvre", "Michel", "Garcia", "David", "Bertrand", "Roux", "Vincent", "Fournier"];
const TAGS = ["Lycée", "Prépa", "École", "Boulot", "Famille", "Sport"];

const admin = new Session(base);
const login = await admin.admin("login", { code: process.env.ADMIN_CODE ?? "" });
if (login.status !== 200) throw new Error("Code organisateur refusé");

const firsts = [...FIRST];
for (let i = firsts.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [firsts[i], firsts[j]] = [firsts[j], firsts[i]];
}
const people = Array.from({ length: count }, (_, i) => {
  const tags = [pick(TAGS)];
  if (rand() < 0.3) tags.push(pick(TAGS.filter((t) => t !== tags[0])));
  return { name: `${firsts[i]} ${pick(LAST)}`, tags };
});
await admin.admin("addGuests", { lines: people.map((p) => `${p.name} ; ${p.tags.join(", ")}`).join("\n") });
if ((await admin.admin("state")).data.options.length === 0) await admin.admin("generateOptions", { birthday });
const state = (await admin.admin("state")).data;
const guests = state.guests;
const tagName = Object.fromEntries(state.tags.map((t) => [t.id, t.name]));
const sessions = new Map();

// 80 % ouvrent leur lien ; la plupart répondent au sondage et déclarent des liens.
for (const g of guests) {
  if (rand() > 0.8) continue;
  const s = new Session(base);
  await s.get(`/i/${g.token}`);
  await s.get("/api/state");
  sessions.set(g.id, s);
  if (rand() < 0.85) {
    for (const o of state.options) {
      const x = rand();
      const july = o.start.slice(5, 7) === birthday.slice(5, 7) ? 0.25 : 0;
      await s.do("availability", { optionId: o.id, status: x < 0.4 + july ? "yes" : x < 0.65 + july ? "maybe" : "no" });
    }
  }
  if (rand() < 0.5) await s.do("contact", { email: `${g.firstName.toLowerCase()}.${g.id.slice(0, 4)}@example.org`, consent: true });
}
let links = 0;
for (const a of guests) {
  const s = sessions.get(a.id);
  if (!s) continue;
  for (const b of guests) {
    if (a.id >= b.id) continue;
    const shared = a.tagIds.some((t) => b.tagIds.includes(t));
    const x = rand();
    const level = shared ? (x < 0.3 ? "friend" : x < 0.5 ? "acq" : null) : x < 0.012 ? "friend" : x < 0.04 ? "acq" : null;
    if (level) {
      await s.do("connection", { otherId: b.id, level });
      links++;
    }
  }
}
console.log(`${guests.length} faux invités, ${sessions.size} ont ouvert leur lien, ${links} liens.`);
console.log(`Groupes : ${Object.values(tagName).join(", ")}`);
console.log(`Lien perso d'un invité de démo : ${base}/i/${guests.find((g) => sessions.has(g.id)).token}`);
