// Accès base de données, côté serveur uniquement.
// DATABASE_URL défini -> Postgres (prod). Sinon -> PGlite, un Postgres embarqué
// stocké dans .data/ (dev et tests), pour ne dépendre d'aucun compte.
import { SCHEMA, SEED } from "./schema";

type Row = Record<string, any>;
interface Driver {
  query(text: string, params?: unknown[]): Promise<{ rows: Row[] }>;
  exec(text: string): Promise<unknown>;
}

const g = globalThis as unknown as { __db?: Promise<Driver> };

async function create(): Promise<Driver> {
  let driver: Driver;
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString: url,
      max: Number(process.env.PG_POOL_MAX ?? 3),
      ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : true,
    });
    driver = {
      query: (text, params) => pool.query(text, params as any[]),
      exec: (text) => pool.query(text),
    };
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL manquant en production");
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR ?? ".data/pglite";
    // PGlite ne crée pas les dossiers parents : sans ça, un premier lancement échoue.
    if (dir !== "memory") (await import("node:fs")).mkdirSync(dir, { recursive: true });
    const lite = dir === "memory" ? new PGlite() : new PGlite(dir);
    driver = {
      query: (text, params) => lite.query(text, params as any[]) as Promise<{ rows: Row[] }>,
      exec: (text) => lite.exec(text),
    };
  }
  await driver.exec(SCHEMA);
  const { rows } = await driver.query("select count(*)::int as n from settings");
  if (rows[0].n === 0) await driver.exec(SEED);
  return driver;
}

function db(): Promise<Driver> {
  if (!g.__db) {
    g.__db = create().catch((e) => {
      g.__db = undefined;
      throw e;
    });
  }
  return g.__db;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const d = await db();
  const res = await d.query(text, params);
  return res.rows as T[];
}

export async function q1<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}
