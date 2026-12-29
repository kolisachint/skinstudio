import schema from "../core/schema.sql" with { type: "text" };
import { type Ctx, log, put, type Role, settings } from "../core/access";
import { act, get } from "../core/api";
import { type Db, type In, No, nowAt, str, type Val } from "../core/kit";
import { openLink, useLink, webRequest } from "../core/links";
import { demo, DEMO_LOGINS, DEMO_PASSWORD, demoShift } from "../core/seed";
import { sql } from "./sql";
import { hearOthers, takeAsks, vault } from "./vault";

// The clinic without a server: the real rules on a small database in this browser. The app, the patient's page and the website share it, also in several tabs.

const SQL = await sql(), store = await vault();
let raw = new SQL.Database(), me: { id: number; name: string; role: Role } | null = null, shift = 0, stamp = "", day = "", line: Promise<unknown> = Promise.resolve();
const rows = (q: string, p: Val[]) => { const s = raw.prepare(q); try { s.bind(p); const out: Record<string, Val>[] = []; while (s.step()) out.push(s.getAsObject() as Record<string, Val>); return out; } finally { s.free(); } };
/** Every call to the engine waits its turn, so there is no need for more than one change at a time. */
const db: Db = {
  all: async (q, ...p) => rows(q, p) as never, get: async (q, ...p) => rows(q, p)[0] as never,
  run: async (q, ...p) => { raw.run(q, p); return Number(rows("select last_insert_rowid() as id", [])[0]?.["id"] ?? 0); },
  tx: async (f) => { if (inside) return await f(db); inside = true; raw.run("begin"); try { const out = await f(db); raw.run("commit"); return out; } catch (e) { raw.run("rollback"); throw e; } finally { inside = false; } },
};
let inside = false;
/** Tables or sample people of an older version of this page do not fit any more. Then the demo starts again. */
const MADE = `4-${[...String(schema)].reduce((h, x) => (h * 31 + x.charCodeAt(0)) | 0, 7)}`;
const use = (bytes?: Uint8Array) => { raw.close(); raw = new SQL.Database(bytes); raw.run("pragma foreign_keys = on"); };
const now = () => nowAt(Date.now() + shift);
async function keep(): Promise<void> { const bytes = raw.export(); raw.run("pragma foreign_keys = on"); stamp = `${Date.now()}-${Math.random()}`; await store.save({ stamp, day, bytes, made: MADE }).catch(() => {}); }
// The demo's clock stands still while no page of it is open. Otherwise everybody would be late when someone comes back in the evening.
const SEEN = "skin-seen", seen = (): number => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } }, see = () => { try { if (document.visibilityState === "visible") localStorage.setItem(SEEN, String(Date.now())); } catch { /* the clock runs on */ } };
async function fresh(): Promise<void> {
  see(); use(); raw.exec(String(schema)); shift = demoShift(Date.now()); day = now().date;
  await db.tx(async (t) => { await demo(t, now(), (p) => `plain:${p}`); await put(t, "shift", shift); await put(t, "backupPass", "demo"); });
  await keep();
}
async function pause(): Promise<void> {
  if (document.visibilityState !== "visible") return;
  const last = seen(), away = Date.now() - last;
  see();
  if (last && away > 30_000 && now().date === day) { shift -= away; await put(db, "shift", shift); await keep(); }
}
setInterval(see, 5_000); addEventListener("pagehide", see);
/** Takes over what another page changed. A demo of yesterday starts again. */
async function catchUp(): Promise<void> {
  const k = await store.load().catch(() => null);
  if (k && k.made === MADE && k.stamp !== stamp) { try { use(k.bytes); shift = (await settings(db)).shift; stamp = k.stamp; day = k.day; } catch { stamp = ""; } }
  if (!stamp || now().date !== day || nowAt(Date.now() + demoShift(Date.now())).date !== day) await fresh(); else await pause();
  const asks = takeAsks();
  for (const a of asks) await webRequest(db, now(), a).catch(() => {});
  if (asks.length) { await keep(); tell(); }
}
const locks = async <T>(f: () => Promise<T>): Promise<T> => { try { if (navigator.locks) return await navigator.locks.request("skin-studio-demo", f) as T; } catch (e) { if (!(e instanceof DOMException)) throw e; } return await f(); };
const turn = <T>(change: boolean, f: () => Promise<T>): Promise<T> => { const next = line.then(() => locks(async () => { await catchUp(); try { return await f(); } finally { if (change) { await keep(); tell(); } } })); line = next.catch(() => {}); return next; };

const heard = new Set<() => void>(), tell = hearOthers(() => heard.forEach((f) => f())), kept = new Map<string, Uint8Array>();
export const listen = (f: () => void): (() => void) => { heard.add(f); return () => heard.delete(f); };
export const backupOf = (file: string): Uint8Array => kept.get(file) ?? new Uint8Array();
const ctx = (): Ctx => { if (!me) throw new No("Sign in first.", 401); return { db, me, now: now() }; };
const boss = (): Ctx => { const c = ctx(); if (c.me.role !== "owner") throw new No("Your login cannot do this.", 403); return c; };
const inner = (b: In): In => (b["input"] as In | undefined) ?? {};
/** Stays signed in after a reload, in this tab only. */
const remember = (login: string) => { try { if (login) sessionStorage.setItem("skin-as", login); else sessionStorage.removeItem("skin-as"); } catch { /* a reload asks again */ } };
const person = async (login: string) => (await db.get<{ id: number; name: string; role: Role }>("select id, name, role from users where login = ? and active = 1", login)) ?? null;
let back = (() => { try { return sessionStorage.getItem("skin-as") ?? ""; } catch { return ""; } })();
const CHANGES = new Set(["/api/do", "/api/login", "/api/backup", "/api/web/request", "/api/web/open", "/api/web/do"]);

async function answer(path: string, b: In, headers: Record<string, string>): Promise<unknown> {
  if (back) { me ??= await person(back); back = ""; }
  if (path === "/api/state") return { me: me !== null, setup: false, clinic: (await settings(db)).clinic, demo: { logins: DEMO_LOGINS.map(([login, name]) => ({ login, name })), password: DEMO_PASSWORD } };
  if (path === "/api/login") { const u = await person(str(b, "login")); if (!u) throw new No("The login name is not right.", 401); me = u; remember(str(b, "login")); await log(ctx(), "login", "Signed in"); return { ok: true }; }
  if (path === "/api/logout") { me = null; remember(""); return {}; }
  if (path === "/api/get") return await get(str(b, "name"), ctx(), inner(b));
  if (path === "/api/do") return await act(str(b, "name"), ctx(), inner(b));
  if (path === "/api/web/request") return await webRequest(db, now(), b);
  if (path === "/api/web/open") return await openLink(db, now(), b);
  if (path === "/api/web/do") return await useLink(db, now(), b);
  if (path === "/api/demo") { boss(); await fresh(); tell(); kept.clear(); me = null; remember(""); return { say: "The demo starts again" }; }
  if (path === "/api/backup") { const c = boss(), file = `demo-${c.now.at.replace(/[:T]/g, "-")}-${kept.size + 1}.db`; await log(c, "backup", "Made a backup"); const data = raw.export(); raw.run("pragma foreign_keys = on"); kept.set(file, data); new SQL.Database(data).close(); await db.run("insert into backups (at, file, bytes, how, tested) values (?,?,?,'by hand',?)", c.now.at, file, data.length, c.now.at); return { say: "The backup is made and tested. In this demo page it is not encrypted" }; }
  if (path === "/api/backup-test") { boss(); const t = new SQL.Database(kept.get(str(inner(b), "file"))), n = t.exec("select (select count(*) from patients), (select count(*) from invoices)")[0]?.values[0] ?? []; t.close(); return { say: `The backup opens: ${n[0]} patients and ${n[1]} bills` }; }
  if (path === "/api/restore") {
    boss();
    const data = kept.get(headers["x-backup-file"] ?? ""), all = await db.all<{ at: string; file: string; bytes: number; how: string; tested: string }>("select * from backups");
    if (!data) throw new No("That backup was not found. This demo keeps backups only until a reload.", 404);
    use(data); await db.run("delete from backups");
    for (const x of all) await db.run("insert into backups (at, file, bytes, how, tested) values (?,?,?,?,?)", x.at, x.file, x.bytes, x.how, x.tested);
    await log(ctx(), "restore", "Restored a backup"); await keep(); tell(); return { say: "Restored: everything is as it was in the backup" };
  }
  throw new No("This works only in the installed app.", 404);
}
/** The same calls as the server's, with the same answers. */
export async function call(path: string, body: In, headers: Record<string, string> = {}): Promise<unknown> {
  const v = await turn(CHANGES.has(path), () => answer(path, body, headers));
  if (CHANGES.has(path) && path !== "/api/login") heard.forEach((f) => f());
  return JSON.parse(JSON.stringify(v ?? {}));
}
