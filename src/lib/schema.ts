// Schéma idempotent, appliqué au démarrage. Les dates de weekend sont du texte
// 'YYYY-MM-DD' pour éviter tout décalage de fuseau entre pilotes.
export const SCHEMA = `
create table if not exists guests (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  first_name text not null,
  last_name text not null default '',
  photo_b64 text,
  photo_v int not null default 0,
  email text,
  email_consent_at timestamptz,
  unsub_token text not null unique,
  essential boolean not null default false,
  first_seen_at timestamptz,
  first_answer_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null,
  created_by uuid references guests(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists tags_name_idx on tags (lower(name));

create table if not exists guest_tags (
  guest_id uuid not null references guests(id) on delete cascade,
  tag_id uuid not null references tags(id) on delete cascade,
  primary key (guest_id, tag_id)
);

-- Un seul lien par paire : a_id < b_id. Pas de ligne = inconnu.
create table if not exists connections (
  a_id uuid not null references guests(id) on delete cascade,
  b_id uuid not null references guests(id) on delete cascade,
  level text not null check (level in ('friend', 'acq')),
  updated_by uuid references guests(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (a_id, b_id),
  check (a_id < b_id)
);

create table if not exists date_options (
  id uuid primary key default gen_random_uuid(),
  start_date text not null,
  end_date text not null,
  label text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists availabilities (
  guest_id uuid not null references guests(id) on delete cascade,
  option_id uuid not null references date_options(id) on delete cascade,
  status text not null check (status in ('yes', 'maybe', 'no')),
  updated_at timestamptz not null default now(),
  primary key (guest_id, option_id)
);

create table if not exists settings (
  key text primary key,
  value text not null
);

-- Essais de connexion à l'espace organisateur, pour verrouiller après trop d'échecs.
-- ok : null tant que l'essai est en cours, puis true ou false. ip : adresse réseau de l'essai.
create table if not exists admin_logins (
  id bigserial primary key,
  ok boolean,
  at timestamptz not null default now()
);
alter table admin_logins add column if not exists ip text not null default '';
create index if not exists admin_logins_at_idx on admin_logins (at);

create table if not exists mail_log (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  body text not null,
  audience text not null,
  sent_count int not null default 0,
  failed_count int not null default 0,
  created_at timestamptz not null default now()
);

-- Nouvelles publiées par l'organisateur, lisibles sur le site (pour ceux qui ne veulent pas de mails).
create table if not exists news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Dernière visite de la page des nouvelles, pour signaler celles pas encore lues.
alter table guests add column if not exists news_seen_at timestamptz;

-- "Je ne connais pas 3 personnes" : noms d'invités proposés et message pour l'organisateur.
create table if not exists suggestions (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid references guests(id) on delete cascade,
  names text not null default '',
  message text not null default '',
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
`;

// Données de départ, insérées une seule fois (base vide). Tout est modifiable dans /admin.
// Pas de weekends ici : ils sont calculés dans /admin à partir de la date d'anniversaire.
export const SEED = `
insert into settings (key, value) values
  ('title', 'Les Retrouvailles'),
  ('host', 'Amaury'),
  ('intro', 'Pour mon anniversaire, j''organise un weekend avec les amis de toutes les époques : lycée, prépa, école, boulot.

Trois jours, deux nuits, tout le monde au même endroit. Beaucoup d''entre vous ne se connaissent pas encore, c''est aussi l''occasion.

Pour commencer, il faut une date : indique tes dispos.'),
  ('birthday', ''),
  ('deadline', ''),
  ('chosen_option', ''),
  ('map_gate_links', '3'),
  ('invite_template', 'Salut {prenom} ! J''organise un grand weekend de retrouvailles pour mon anniv, avec les potes de toutes les époques. Tout est expliqué ici, c''est ton lien perso (ne le partage pas) : {lien}
Dis-moi tes dispos, ça prend 1 minute !');

insert into tags (name, color) values
  ('Lycée', '#FF5C8A'),
  ('Prépa', '#3A2BE8'),
  ('École', '#12B886'),
  ('Boulot', '#FF8A1F'),
  ('Famille', '#9B5DE5'),
  ('Sport', '#00A8E8');
`;

export const TAG_COLORS = [
  "#FF5C8A", "#3A2BE8", "#12B886", "#FF8A1F", "#9B5DE5", "#00A8E8",
  "#E5B700", "#E03131", "#0B7285", "#D6336C", "#5C7CFA", "#74B816",
];
