import initSqlJs from "sql.js/dist/sql-asm.js";
import schema from "../core/schema.sql" with { type: "text" };
import { type Ctx, log, put, type Role, settings } from "../core/access";
import { act, get } from "../core/api";
import { type Db, type In, No, nowAt, str, type Val } from "../core/kit";
import { demo, DEMO_LOGINS, DEMO_PASSWORD, demoShift } from "../core/seed";
import { answerWith, Refused } from "../web/client";

// The same app without a server: the real rules on a small database inside this page. Nothing leaves the page, and closing it forgets everything.

const SQL = await initSqlJs();
let raw = new SQL.Database(), me: { id: number; name: string; role: Role } | null = null, shift = 0, line: Promise<unknown> = Promise.resolve();
const rows = (sql: string, p: Val[]) => { const s = raw.prepare(sql); try { s.bind(p); const out: Record<string, Val>[] = []; while (s.step()) out.push(s.getAsObject() as Record<string, Val>); return out; } finally { s.free(); } };
const inside: Db = {
  all: async (sql, ...p) => rows(sql, p) as never, get: async (sql, ...p) => rows(sql, p)[0] as never,
  run: async (sql, ...p) => { raw.run(sql, p); return Number(rows("select last_insert_rowid() as id", [])[0]?.["id"] ?? 0); }, tx: (f) => f(inside),
};
const db: Db = { ...inside, tx: (f) => { const next = line.then(async () => { raw.run("begin"); try { const out = await f(inside); raw.run("commit"); return out; } catch (e) { raw.run("rollback"); throw e; } }); line = next.catch(() => {}); return next; } };
async function fresh(): Promise<void> {
  raw.close(); raw = new SQL.Database(); raw.run("pragma foreign_keys = on"); raw.exec(String(schema));
  shift = demoShift(Date.now());
  await db.tx(async (t) => { await demo(t, nowAt(Date.now() + shift), (p) => `plain:${p}`); await put(t, "shift", shift); await put(t, "backupPass", "demo"); });
}
await fresh();
const kept = new Map<string, Uint8Array>(), heard = new Set<() => void>();
const ctx = (): Ctx => { if (!me) throw new No("Sign in first.", 401); return { db, me, now: nowAt(Date.now() + shift) }; };
const boss = (): Ctx => { const c = ctx(); if (c.me.role !== "owner") throw new No("Your login cannot do this.", 403); return c; };
const inner = (b: In): In => (b["input"] as In | undefined) ?? {};
async function answer(path: string, b: In, headers: Record<string, string>): Promise<unknown> {
  if (path === "/api/state") return { me: me !== null, setup: false, clinic: (await settings(db)).clinic, demo: { logins: DEMO_LOGINS.map(([login, name]) => ({ login, name })), password: DEMO_PASSWORD } };
  if (path === "/api/login") { const u = await db.get<{ id: number; name: string; role: Role }>("select id, name, role from users where login = ? and active = 1", str(b, "login")); if (!u) throw new No("The login name is not right.", 401); me = u; await log(ctx(), "login", "Signed in"); return { ok: true }; }
  if (path === "/api/logout") { me = null; return {}; }
  if (path === "/api/get") return await get(str(b, "name"), ctx(), inner(b));
  if (path === "/api/do") return await act(str(b, "name"), ctx(), inner(b));
  if (path === "/api/demo") { boss(); await fresh(); kept.clear(); me = null; return { say: "The demo starts again" }; }
  if (path === "/api/backup") { const c = boss(), file = `demo-${c.now.at.replace(/[:T]/g, "-")}-${kept.size + 1}.db`; await log(c, "backup", "Made a backup"); const data = raw.export(); raw.run("pragma foreign_keys = on"); kept.set(file, data); new SQL.Database(data).close(); await db.run("insert into backups (at, file, bytes, how, tested) values (?,?,?,'by hand',?)", c.now.at, file, data.length, c.now.at); return { say: "The backup is made and tested. In this demo page it is not encrypted" }; }
  if (path === "/api/backup-test") { boss(); const t = new SQL.Database(kept.get(str(inner(b), "file"))), n = t.exec("select (select count(*) from patients), (select count(*) from invoices)")[0]?.values[0] ?? []; t.close(); return { say: `The backup opens: ${n[0]} patients and ${n[1]} bills` }; }
  if (path === "/api/restore") {
    boss();
    const data = kept.get(headers["x-backup-file"] ?? ""), list = await db.all<{ at: string; file: string; bytes: number; how: string; tested: string }>("select * from backups");
    if (!data) throw new No("That backup was not found.", 404);
    raw.close(); raw = new SQL.Database(data); raw.run("pragma foreign_keys = on"); await db.run("delete from backups");
    for (const x of list) await db.run("insert into backups (at, file, bytes, how, tested) values (?,?,?,?,?)", x.at, x.file, x.bytes, x.how, x.tested);
    await log(ctx(), "restore", "Restored a backup"); return { say: "Restored: everything is as it was in the backup" };
  }
  throw new No("This works only in the installed app.", 404);
}
// Shown inside another page, a browser blocks printing and plain downloads. claude.ai offers its own way to save a file.
const framed = window.self !== window.top;
interface Saver { save(f: { filename: string; data: Blob }): Promise<unknown> }
const claude = (window as unknown as { claude?: { use(name: string): Promise<Saver | null> } }).claude, saver = framed && claude ? claude.use("downloads").catch(() => null) : null;
const NO_FILE = "This demo page cannot save files here. The real app can.";
answerWith({
  local: true,
  paper: framed ? "This demo page cannot print. The real app prints this sheet." : undefined,
  ...(framed ? { keep: async (filename: string, data: Blob) => {
    const s = await Promise.race([saver, new Promise<null>((r) => setTimeout(r, 4000, null))]);
    try { if (!s) return NO_FILE; await s.save({ filename, data }); return ""; } catch { return "The file was not saved."; }
  } } : {}),
  async send(path, body, o) { try { const v = await answer(path, body as In, o?.headers ?? {}); if (path === "/api/do") heard.forEach((f) => f()); return JSON.parse(JSON.stringify(v ?? {})); } catch (e) { if (e instanceof No) throw new Refused(e.message, e.code); console.error(e); throw new Refused("Something went wrong and nothing was saved. Try again.", 500); } },
  listen: (f) => { heard.add(f); return () => heard.delete(f); },
  download: async (file) => new Blob([(kept.get(file) ?? new Uint8Array()) as BlobPart]),
});
await import("../web/main");
