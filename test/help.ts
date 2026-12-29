import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/server/app";
import type { Acts, Gets, Out } from "../src/core/api";
import { DEMO_PASSWORD } from "../src/core/seed";
import { database, type Place } from "./database";

// A real server on a real port with the demo clinic, and people who sign in to it with a cookie.
export type Role = "owner" | "doctor" | "reception" | "staff" | "tenant";
export interface Person { get<K extends keyof Gets>(name: K, input?: object): Promise<Out<Gets[K]>>; do<K extends keyof Acts>(name: K, input?: object): Promise<Out<Acts[K]>>; raw(path: string, init?: RequestInit): Promise<Response>; refused(kind: "get" | "do", name: string, input?: object): Promise<{ code: number; say: string }> }
const START = Date.parse("2026-12-29T11:40:00+05:30"), filled = new Map<boolean, Promise<Place>>();
/** The first clinic of each kind is filled by the app itself. The others are copies of it. */
const model = (demo: boolean): Promise<Place> => { let m = filled.get(demo); if (!m) { m = database().then(async (d) => { const app = await createApp({ dir: tmpdir(), demo, url: d.url, owner: d.owner, clock: () => START }); await app.close(); return d; }); filled.set(demo, m); } return m; };
/** With `same`, a second server works on the data of another clinic. */
export async function clinic(demo = true, same?: Place) {
  const dir = mkdtempSync(join(tmpdir(), "skin-")), at = same ?? await database((await model(demo)).name);
  let t = START;
  const app = await createApp({ dir, demo, url: at.url, clock: () => t }), server = Bun.serve({ port: 0, fetch: (r) => app.answer(r, "127.0.0.1") }), url = server.url.origin;
  const H = { "x-skin": "1", "content-type": "application/json" };
  async function signIn(login: string, password = DEMO_PASSWORD): Promise<Person> {
    const r = await fetch(`${url}/api/login`, { method: "POST", headers: H, body: JSON.stringify({ login, password }) });
    if (!r.ok) throw new Error(((await r.json()) as { error: string }).error);
    return person((r.headers.get("set-cookie") ?? "").split(";")[0] ?? "");
  }
  function person(cookie: string): Person {
    const raw = (path: string, init: RequestInit = {}) => fetch(url + path, { method: "POST", ...init, headers: { ...H, cookie, ...(init.headers as Record<string, string>) } });
    const call = async (kind: string, name: string, input: object) => { const r = await raw(`/api/${kind}`, { body: JSON.stringify({ name, input }) }), v = (await r.json()) as { error?: string }; if (!r.ok) throw Object.assign(new Error(v.error), { code: r.status }); return v; };
    return { raw, get: (n, i = {}) => call("get", n, i) as never, do: (n, i = {}) => call("do", n, i) as never, refused: (k, n, i = {}) => call(k, n, i).then(() => ({ code: 200, say: "" }), (e: Error & { code: number }) => ({ code: e.code, say: e.message })) };
  }
  return { url, app, at, dir, signIn, nobody: person(""), wait: (minutes: number) => { t += minutes * 60_000; }, stop: async () => { await server.stop(true); await app.close(); if (!same) await at.drop(); rmSync(dir, { recursive: true, force: true }); } };
}
