// Weekends candidats calculés à partir de la date d'anniversaire :
// 1. tous les weekends (vendredi au dimanche) des 4 semaines avant et après ;
// 2. les grands weekends (jour férié collé au weekend) dans les 4 mois avant et après.
// Fonction pure, dates en UTC pour éviter tout décalage.

export type Proposal = { start: string; end: string; label: string };

const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);
const weekday = (t: number) => new Date(t).getUTCDay(); // 0 = dimanche

// Dimanche de Pâques (algorithme grégorien anonyme).
function easter(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(year, month, day);
}

// Jours fériés français. "of" sert à écrire "Weekend de Pâques", "Pont du 8 mai".
function holidays(year: number): { t: number; of: string }[] {
  const e = easter(year);
  return [
    { t: utc(year, 1, 1), of: "du Nouvel An" },
    { t: e + DAY, of: "de Pâques" },
    { t: utc(year, 5, 1), of: "du 1er mai" },
    { t: utc(year, 5, 8), of: "du 8 mai" },
    { t: e + 39 * DAY, of: "de l'Ascension" },
    { t: e + 50 * DAY, of: "de la Pentecôte" },
    { t: utc(year, 7, 14), of: "du 14 juillet" },
    { t: utc(year, 8, 15), of: "du 15 août" },
    { t: utc(year, 11, 1), of: "de la Toussaint" },
    { t: utc(year, 11, 11), of: "du 11 novembre" },
    { t: utc(year, 12, 25), of: "de Noël" },
  ];
}

function addMonths(t: number, n: number): number {
  const d = new Date(t);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

export const WEEKS_AROUND = 4;
export const MONTHS_AROUND = 4;

export function weekendsAround(birthday: string): Proposal[] {
  const [y, m, d] = birthday.split("-").map(Number);
  const b = utc(y, m, d);

  // Grands weekends : trois jours, dont le férié. Un férié le jeudi ou le mardi donne un pont.
  const from = addMonths(b, -MONTHS_AROUND);
  const to = addMonths(b, MONTHS_AROUND);
  const long: Proposal[] = [];
  for (const year of new Set([new Date(from).getUTCFullYear(), new Date(to).getUTCFullYear()])) {
    for (const h of holidays(year)) {
      const w = weekday(h.t);
      let start: number;
      let label: string;
      if (w === 1) [start, label] = [h.t - 2 * DAY, `Weekend ${h.of} (lundi férié)`];
      else if (w === 5) [start, label] = [h.t, `Weekend ${h.of} (vendredi férié)`];
      else if (w === 4) [start, label] = [h.t + DAY, `Pont ${h.of} (jeudi férié)`];
      else if (w === 2) [start, label] = [h.t - 3 * DAY, `Pont ${h.of} (mardi férié)`];
      else continue;
      if (start < from || start > to) continue;
      long.push({ start: iso(start), end: iso(start + 2 * DAY), label });
    }
  }

  // Weekends ordinaires : ceux dont le samedi tombe à 4 semaines ou moins de l'anniversaire.
  const regular: Proposal[] = [];
  const firstSaturday = b - WEEKS_AROUND * 7 * DAY + ((6 - weekday(b - WEEKS_AROUND * 7 * DAY) + 7) % 7) * DAY;
  for (let sat = firstSaturday; sat <= b + WEEKS_AROUND * 7 * DAY; sat += 7 * DAY) {
    const p = { start: iso(sat - DAY), end: iso(sat + DAY), label: "" };
    const overlaps = long.some((l) => l.start <= p.end && p.start <= l.end);
    if (!overlaps) regular.push(p);
  }

  return [...long, ...regular].sort((a, c) => a.start.localeCompare(c.start));
}
