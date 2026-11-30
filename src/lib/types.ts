export type Level = "friend" | "acq";
export type Status = "yes" | "maybe" | "no";

export type Tag = { id: string; name: string; color: string };
export type Guest = {
  id: string;
  firstName: string;
  lastName: string;
  photoV: number; // 0 = pas de photo
  tagIds: string[];
  joined: boolean; // a déjà ouvert son lien
  early: boolean; // parmi les 10 premiers à avoir répondu
};
export type Connection = { a: string; b: string; level: Level };
export type DateOption = { id: string; start: string; end: string; label: string };
export type Availability = { g: string; o: string; s: Status };
export type News = { id: string; title: string; body: string; at: string };

export type Settings = {
  title: string;
  host: string;
  intro: string;
  birthday: string; // 'YYYY-MM-DD' ou '' : sert à calculer et expliquer les weekends proposés
  deadline: string; // 'YYYY-MM-DD' ou ''
  chosenOption: string; // id ou ''
  mapGateLinks: number;
  pollOpen: boolean;
};

export type MeState = {
  id: string;
  email: string;
  consent: boolean;
  isAdmin: boolean;
  suggested: boolean; // a proposé des invités : la carte s'ouvre même sans 3 liens
  newsSeenAt: string | null;
};

export type AppState = {
  me: MeState | null;
  settings: Settings;
  guests: Guest[];
  tags: Tag[];
  connections: Connection[];
  options: DateOption[];
  availabilities: Availability[];
  news: News[];
};
