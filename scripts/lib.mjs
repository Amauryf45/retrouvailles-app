// Petit client HTTP avec cookies, partagé par le test de bout en bout et le jeu de démo.
import { spawn } from "node:child_process";

export class Session {
  constructor(base) {
    this.base = base;
    this.cookies = new Map();
  }
  async request(method, path, body) {
    const res = await fetch(this.base + path, {
      method,
      redirect: "manual",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const i = pair.indexOf("=");
      const value = pair.slice(i + 1);
      if (value) this.cookies.set(pair.slice(0, i), value);
      else this.cookies.delete(pair.slice(0, i));
    }
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data, text, headers: res.headers };
  }
  get(path) {
    return this.request("GET", path);
  }
  post(path, body = {}) {
    return this.request("POST", path, body);
  }
  do(action, body) {
    return this.post(`/api/do/${action}`, body);
  }
  admin(action, body) {
    return this.post(`/api/admin/${action}`, body);
  }
}

// Lance "next start" sur une base en mémoire et attend qu'il réponde.
export async function startServer(port, adminCode) {
  const child = spawn("npx", ["next", "start", "-p", String(port)], {
    // SMOKE_DATABASE_URL permet de rejouer le test sur un vrai Postgres (vide, jetable).
    env: { ...process.env, PGLITE_DIR: "memory", DATABASE_URL: process.env.SMOKE_DATABASE_URL ?? "", ADMIN_CODE: adminCode, SMTP_HOST: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(base + "/api/state");
      if (res.ok) return { base, stop: () => child.kill(), log: () => log };
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error("Le serveur n'a pas démarré :\n" + log);
}
