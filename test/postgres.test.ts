import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import { Database } from "bun:sqlite";
import schemaText from "../src/core/schema.sql" with { type: "text" };
import type { Db, Row, Val } from "../src/core/kit";
import { nowAt } from "../src/core/kit";
import { demo } from "../src/core/seed";
import { createApp } from "../src/server/app";
import { copy } from "../src/server/copy";
import { makeTables, openStore, schema } from "../src/server/store";
import { asRoot, database, who } from "./database";
import { clinic, type Person } from "./help";

// What PostgreSQL must guarantee: the record that nobody can change, one change at a time also with two servers, whole backups, and values that come back exactly.

let c: Awaited<ReturnType<typeof clinic>>;
beforeAll(async () => { c = await clinic(); });
afterAll(() => c.stop());
const TABLES = schema.tables.map((t) => t.name).filter((t) => !["audit", "sessions", "tries", "backups"].includes(t));
/** Everything in the clinic, as text, to compare two moments. */
async function everything(url: string, but: string[] = []): Promise<Record<string, unknown[]>> {
  const q = new SQL(url, { max: 1 }), out: Record<string, unknown[]> = {};
  try { for (const t of TABLES) if (!but.includes(t)) out[t] = [...await q.unsafe(`select x::text from ${t} x order by 1`).values()].flat(); return out; } finally { await q.close(); }
}
const record = (x: typeof c) => x.app.db.all<{ id: number; at: string; who: number | null; act: string; what: string }>("select * from audit order by id");
const press = async (p: Person, path: string, headers: Record<string, string> = {}, body: BodyInit = "{}") => { const r = await p.raw(path, { headers, body }); return { code: r.status, v: await r.json() as { error?: string; file: string; say?: string } }; };

test("the record refuses change, delete and emptying to the app's login, and even its owner needs more than one word", async () => {
  const app = new SQL(c.at.url, { max: 1 }), owner = new SQL(c.at.owner, { max: 1 }), before = await record(c);
  try {
    for (const s of ["update audit set what = 'x'", "delete from audit", "truncate audit", "alter table audit disable trigger all", "drop trigger audit_keep on audit", "drop table audit", "create or replace function refuse() returns trigger language plpgsql as $$ begin return old; end $$", "alter table audit owner to current_user", `set role ${who.owner}`, "set session_replication_role = replica", "truncate invoices"])
      expect([s, await app.unsafe(s).then(() => "done", (e: Error) => e.message)]).toEqual([s, expect.stringMatching(/permission denied|must be owner|must be able/)]);
    // Saying the owner's secret word does not help the app.
    expect(await app.begin(async (q) => { await q.unsafe("set local skin.replacing = 'demo'"); await q.unsafe("delete from payments"); }).then(() => "done", (e: Error) => e.message)).toContain("not deleted");
    for (const [s, say] of [["update audit set what = 'x'", "cannot be changed"], ["delete from audit", "cannot be deleted"], ["truncate audit", "cannot be deleted"], ["truncate invoices cascade", "cannot|not deleted"], ["delete from payments", "not deleted"]] as const) expect(await owner.unsafe(s).then(() => "done", (e: Error) => e.message)).toMatch(new RegExp(say));
    // Emptying the clinic for a restore always leaves a line.
    expect(await app.unsafe("select clinic_replace('', null, '', '')").then(() => "done", (e: Error) => e.message)).toContain("Say why");
  } finally { await app.close(); await owner.close(); }
  await expect(c.app.db.run("delete from audit")).rejects.toThrow("cannot be changed or deleted");
  expect(await record(c)).toEqual(before);
});
test("a real clinic has no way at all to empty the record", async () => {
  const d = await clinic(false), q = new SQL(d.at.url, { max: 1 });
  try { expect(await q.unsafe("select demo_wipe()").then(() => "done", (e: Error) => e.message)).toContain("does not exist"); } finally { await q.close(); await d.stop(); }
});
test("two servers on one database: of two bookings at the same moment, one wins", async () => {
  const other = await clinic(true, c.at), a = await c.signIn("reception"), b = await other.signIn("reception");
  try {
    for (const start of [600, 660, 720, 900, 960]) {
      const r = await Promise.all([1, 4, 6, 7, 10, 12].map((patient, k) => (k % 2 ? a : b).refused("do", "visit.book", { patient, service: 1, doctor: 1, date: "2027-01-19", start })));
      expect(r.map((x) => x.code).sort()).toEqual([200, 400, 400, 400, 400, 400]);
    }
    expect((await a.get("day", { date: "2027-01-19" })).visits.length).toBe(5);
  } finally { await other.stop(); }
});
test("two servers on one database: a payment and a session count once", async () => {
  const other = await clinic(true, c.at), at = [c, other], desk = await Promise.all(at.map((x) => x.signIn("reception"))), doc = await Promise.all(at.map((x) => x.signIn("doctor")));
  try {
    const pooja = (await desk[0]!.get("patient", { id: 4 })).bills.find((b) => b.due > 0), paid = pooja?.paid ?? 0;
    const pays = await Promise.all([0, 1, 0, 1].map((k) => desk[k]!.refused("do", "bill.pay", { id: pooja?.id, paise: pooja?.due, mode: "UPI" })));
    expect(pays.map((x) => x.code).sort()).toEqual([200, 400, 400, 400]);
    const after = await desk[1]!.get("bill", { id: pooja?.id });
    expect([after.paid, after.due]).toEqual([paid + (pooja?.due ?? 0), 0]);
    const busy = (await doc[0]!.get("day")).visits.find((v) => v.patient === 5), v = (await doc[0]!.get("day")).visits.find((x) => x.patient === 8), done = { area: "Legs", skin: "No reaction" };
    await doc[0]!.do("visit.finish", { id: busy?.id, ...done }); await doc[0]!.do("visit.start", { id: v?.id });
    const ends = await Promise.all([0, 1, 0, 1].map((k) => doc[k]!.refused("do", "visit.finish", { id: v?.id, ...done })));
    expect(ends.map((x) => x.code).sort()).toEqual([200, 400, 400, 400]);
    expect((await desk[0]!.get("patient", { id: 8 })).packs[0]?.used).toBe(1);
    expect(await c.app.db.all("select b.id from batches b where b.qty <> (select coalesce(sum(qty), 0) from moves m where m.batch = b.id)")).toEqual([]);
    // Bills made at the same moment get numbers without a gap.
    const made = await Promise.all(Array.from({ length: 8 }, (_, k) => desk[k % 2]!.do("bill.make", { patient: 1, lines: [{ kind: "service", ref: 1, qty: 1 }] }))), n = made.map((x) => Number(x.id.slice(4))).sort((a, b) => a - b);
    expect(n).toEqual(Array.from({ length: 8 }, (_, k) => (n[0] ?? 0) + k));
  } finally { await other.stop(); }
});
test("money, dates and words come back exactly, sort as before, and search as before", async () => {
  const { db } = c.app, back = async (v: Val) => (await db.get<{ value: Val }>("select value from settings where key = ?", await put(v)))?.value, put = async (v: Val) => { await db.run("insert into settings (key, value) values ('probe', ?) on conflict (key) do update set value = excluded.value", v); return "probe"; };
  for (const s of ["", " ", "₹1,23,456.50", "it's \"so\" \\ 100% _", "line\nline\ttab", "मराठी 😀", "'; drop table audit; --", "2026-02-29", "null", "x".repeat(300_000)]) expect(await back(s)).toBe(s);
  expect(await back("a\0b")).toBe("ab");
  const id = await db.run("insert into expenses (kind, category, paise, mode, date, by) values ('expense', 'Rent', ?, 'UPI', '2024-02-29', 1)", 9_007_199_254_740_991);
  const e = await db.get("select paise, date, cancelled, paise > 1 as large, (select count(*) from rooms) as n from expenses where id = ?", id);
  expect(e).toEqual({ paise: 9_007_199_254_740_991, date: "2024-02-29", cancelled: null, large: 1, n: 4 });
  expect((await db.get<{ n: number }>("select sum(paise) n from expenses where id <> ?", id))?.n).toBe(11_300_000);
  await expect(db.run("update expenses set paise = ? where id = ?", 10.5, id)).rejects.toThrow("whole numbers");
  // Empty values first, capitals before small letters, in any language of the server.
  for (const n of ["b", "B", "a", "é", "A"]) await db.run("insert into messages (name, body) values (?, '50% \\ off_')", `~${n}`);
  expect((await db.all("select name from messages where name like '~%' order by name")).map((r) => r["name"])).toEqual(["~A", "~B", "~a", "~b", "~é"]);
  expect((await db.all("select name from messages where name like ? order by name", "~A")).length).toBe(2);
  expect((await db.all("select 1 from messages where body like ?", "%\\ OFF%")).length).toBe(5);
  expect((await db.all<{ next: string | null }>("select next from leads order by next"))[0]?.next).toBeNull();
  await db.run("delete from messages where name like '~%'"); await db.run("delete from settings where key = 'probe'");
  // A refusal halfway through leaves no trace, and a number that was used once is not given again.
  const last = await db.run("insert into follows (patient, why, date) values (1, 'x', '2027-01-01')");
  await db.run("delete from follows where id = ?", last);
  await expect(db.tx(async (t) => { await t.run("insert into follows (patient, why, date) values (1, 'y', '2027-01-01')"); await t.tx(async (u) => { await u.run("insert into follows (patient, why, date) values (99999, 'y', '2027-01-01')"); }); })).rejects.toThrow();
  expect(await db.get("select 1 from follows where why = 'y'")).toBeUndefined();
  expect(await db.run("insert into follows (patient, why, date) values (1, 'z', '2027-01-01')")).toBeGreaterThan(last);
});
test("a backup brings back every table exactly, keeps the photos, and the record only grows", async () => {
  const d = await clinic(), boss = await d.signIn("owner");
  try {
    const { file } = (await press(boss, "/api/backup")).v, was = await everything(d.at.url, ["settings"]), photo = await boss.get("photo", { id: 1 });
    const extra = await boss.do("patient.add", { name: "After Backup", mobile: "00000 88888", age: 40, gender: "M", source: "Google", notice: true });
    await boss.do("bill.make", { patient: extra.id, lines: [{ kind: "service", ref: 1, qty: 1 }] });
    const lines = await record(d), r = await press(boss, "/api/restore", { "x-backup-file": file });
    expect(r.v.say).toBe("Restored: 25 patients and 38 bills");
    expect(await everything(d.at.url, ["settings"])).toEqual(was);
    expect(await boss.get("photo", { id: 1 })).toEqual(photo); // and the owner is still signed in
    // What was written after the backup stays in the record, with one new line.
    const now = await record(d);
    expect(now.slice(0, lines.length)).toEqual(lines);
    expect(now.slice(lines.length).map((l) => [l.who, l.act])).toEqual([[1, "restore"]]);
    await expect(d.app.db.run("update audit set what = 'x'")).rejects.toThrow("cannot be changed");
    await expect(d.app.db.run("delete from payments")).rejects.toThrow("not deleted");
    // The number of the patient who is gone is not given to somebody else.
    expect((await boss.do("patient.add", { name: "Next Person", mobile: "00000 88889", age: 40, gender: "M", source: "Google", notice: true })).id).toBeGreaterThan(extra.id);
    // The day before the restore is kept too, in case it was the wrong backup.
    const kept = (await boss.get("setup")).backups;
    expect(kept.map((b) => [b.how, Boolean(b.tested)])).toEqual([["before a restore", true], ["by hand", true]]);
    await press(boss, "/api/restore", { "x-backup-file": kept[0]?.file ?? "" });
    expect((await boss.get("patients", { q: "After Backup" })).list.length).toBe(1);
    expect((await record(d)).length).toBe(now.length + 2); // Next Person and this restore. Nothing twice.
    // Nothing readable lies in the folder.
    for (const f of readdirSync(join(d.dir, "demo-backups"))) { const b = readFileSync(join(d.dir, "demo-backups", f)); expect([f, b.includes("Sunita"), b.includes("patients")]).toEqual([f, false, false]); }
  } finally { await d.stop(); }
});
test("a damaged backup changes nothing", async () => {
  const d = await clinic(), boss = await d.signIn("owner");
  try {
    const { file } = (await press(boss, "/api/backup")).v, path = join(d.dir, "demo-backups", file), good = readFileSync(path), was = await everything(d.at.url), lines = await record(d);
    for (const at of [3, 20, 60, good.length >> 1, good.length - 3]) {
      const bad = Buffer.from(good); bad[at] = (bad[at] ?? 0) ^ 1; writeFileSync(path, bad);
      expect([at, (await press(boss, "/api/restore", { "x-backup-file": file })).code]).toEqual([at, 400]);
    }
    writeFileSync(path, good.subarray(0, good.length - 100)); expect((await press(boss, "/api/restore", { "x-backup-file": file })).code).toBe(400);
    expect(await everything(d.at.url)).toEqual(was); expect((await record(d)).length).toBe(lines.length);
  } finally { await d.stop(); }
});
test("a clinic moves to another server with its backup, and its record comes along", async () => {
  const start = async (x: typeof c, name: string) => { await x.nobody.raw("/api/setup", { body: JSON.stringify({ name, login: "asha", password: "a long password", code: x.app.setupCode }) }); return await x.signIn("asha", "a long password"); };
  const a = await clinic(false), b = await clinic(false);
  b.wait(5);
  try {
    const old = await start(a, "Asha Owner"), fresh = await start(b, "Somebody Else"), pass = "the backup password";
    await press(old, "/api/backup-password", {}, JSON.stringify({ input: { password: pass } }));
    await old.do("patient.add", { name: "Moves Along", mobile: "00000 00001", age: 40, gender: "F", source: "Google", notice: true });
    const { file } = (await press(old, "/api/backup")).v, bytes = await (await old.raw(`/api/backup/${file}`, { method: "GET" })).arrayBuffer(), mine = (await record(b)).length;
    expect((await press(fresh, "/api/restore", { "x-backup-password": "wrong password" }, bytes)).v.error).toBe("The backup password is wrong, or the file is damaged.");
    expect((await press(fresh, "/api/restore", { "x-backup-password": pass }, bytes)).code).toBe(200);
    expect((await fresh.get("patients")).list.map((p) => p.name)).toEqual(["Moves Along"]);
    const lines = await record(b), came = (await record(a)).slice(0, -1).map((l) => l.what); // The last line of the old server is the download.
    expect(lines.slice(mine, -1).map((l) => l.what)).toEqual(came);
    expect((await press(fresh, "/api/restore", { "x-backup-password": pass }, bytes)).code).toBe(200);
    expect((await record(b)).filter((l) => l.what === "Added Moves Along").length).toBe(1);
    // A backup of the demo has no place in a clinic, and the other way round.
    expect((await press(await c.signIn("owner"), "/api/restore", {}, bytes)).v.error).toContain("only from its own list");
    const shown = (await press(await c.signIn("owner"), "/api/backup")).v.file;
    expect((await press(fresh, "/api/restore", { "x-backup-password": "demo-backup-password" }, readFileSync(join(c.dir, "demo-backups", shown)))).v.error).toContain("backup of the demo");
  } finally { await a.stop(); await b.stop(); }
});
test("a later version adds its columns, tables and rules to a clinic that is in use", async () => {
  const d = await clinic(), q = new SQL(d.at.owner, { max: 1, connection: { client_min_messages: "warning" } }), leads = (await d.app.db.all("select id, name from leads order by id")).length;
  try {
    expect((await makeTables({ owner: d.at.owner, url: d.at.url, demo: true })).steps).toBe(0);
    // As if the clinic was made by an older app.
    await q.unsafe("alter table leads drop column note; drop table links; drop index audit_patient; drop trigger rx_fixed on rx; alter table payments drop constraint payments_by_ref; alter table expenses drop constraint expenses_kind_check; alter table expenses add constraint expenses_kind_check check (kind in ('expense', 'payout', 'rent')); comment on constraint expenses_kind_check on expenses is 'an older rule'; alter table rooms add column gone text not null default ''; alter table rooms alter column gone drop default");
    await expect(openStore(d.at.url)).rejects.toThrow("missing or older than the app");
    expect((await makeTables({ owner: d.at.owner, url: d.at.url, demo: true })).steps).toBeGreaterThan(8);
    const s = await openStore(d.at.url);
    try {
      expect((await s.all("select note from leads")).map((x) => x["note"])).toEqual(Array(leads).fill(""));
      await s.run("insert into rooms (name) values ('New room')"); await s.all("select * from links");
      await expect(s.run("update rx set lines = '[]'")).rejects.toThrow("locked"); await expect(s.run("update audit set what = 'x'")).rejects.toThrow("cannot be changed");
    } finally { await s.close(); }
    await q.unsafe("comment on column leads.name is 'text'");
    await expect(makeTables({ owner: d.at.owner, url: d.at.url, demo: true })).rejects.toThrow("never changes one");
  } finally { await q.close(); await d.stop(); }
});
test("what is wrong with the set-up is said in plain words, without the password", async () => {
  const say = (f: Promise<unknown>) => f.then(() => "fine", (e: Error) => e.message), { url, owner } = c.at, empty = await database();
  try {
    const all = await Promise.all([openStore(undefined), openStore("clinic.db"), openStore(url.replace("test-password", "secret-word")), openStore(url.replace(/\/[^/]*$/, "/nowhere")), openStore(url.replace(/:\d+\//, ":9/")), openStore(owner), openStore(empty.url), makeTables({ owner, url: owner }), makeTables({ owner, url }), createApp({ dir: tmpdir(), demo: false, url })].map(say));
    for (const [i, x] of ["is not set", "not an address", "", "no database called", "No PostgreSQL answers", "not the owner's", "missing or older", "same login", "holds the demo", "holds the demo"].entries()) expect(all[i]).toContain(x);
    expect(all[2]).toMatch(/^fine$|refused the login "skin_/); // A throwaway PostgreSQL asks for no password.
    expect(all.join(" ")).not.toMatch(/secret-word|test-password/);
  } finally { await empty.drop(); }
});
test("the app comes back by itself when the database was away for a moment", async () => {
  const d = await clinic(), desk = await d.signIn("reception");
  try {
    await asRoot(`select pg_terminate_backend(pid) from pg_stat_activity where datname = '${d.at.name}'`);
    for (let k = 0; k < 20 && (await d.nobody.raw("/healthz", { method: "GET" })).status !== 200; k++) await Bun.sleep(50);
    expect((await d.nobody.raw("/healthz", { method: "GET" })).status).toBe(200);
    await desk.do("advance.take", { patient: 1, paise: 100, mode: "Cash" });
    expect((await desk.get("patient", { id: 1 })).advance).toBe(100);
  } finally { await d.stop(); }
});
test("a clinic of the older app moves over from its SQLite file, once", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "skin-old-")), "clinic.db"), old = new Database(file), to = await database();
  old.exec(`pragma foreign_keys = on; ${String(schemaText)}`);
  const db: Db = { all: async (s, ...p) => old.query(s).all(...p) as never, get: async (s, ...p) => (old.query(s).get(...p) ?? undefined) as never, run: async (s, ...p) => Number(old.query(s).run(...p).lastInsertRowid), tx: async (f) => await f(db) };
  await demo(db, nowAt(Date.parse("2026-12-29T11:40:00+05:30")), (p) => Bun.password.hashSync(p, { algorithm: "argon2id", memoryCost: 1024, timeCost: 1 }));
  await makeTables({ owner: to.owner, url: to.url });
  await expect(copy(file, to.url)).rejects.toThrow("holds the demo");
  old.exec("delete from settings where key = 'demo'");
  try {
    expect(await copy(file, to.url)).toEqual({ patients: 25, invoices: 38 });
    const s = await openStore(to.url), same = (r: Row[]) => r.map((x) => JSON.stringify(x)).sort();
    try { for (const t of TABLES) expect([t, same(await s.all(`select * from ${t}`))]).toEqual([t, same(old.query(`select * from ${t}`).all() as Row[])]); } finally { await s.close(); }
    await expect(copy(file, to.url)).rejects.toThrow("holds a clinic already");
    const app = await createApp({ dir: join(file, ".."), demo: false, url: to.url });
    expect((await app.answer(new Request("http://clinic.test/api/login", { method: "POST", headers: { "x-skin": "1" }, body: JSON.stringify({ login: "reception", password: "skin-studio-demo" }) }))).status).toBe(200);
    await app.close();
  } finally { old.close(); await to.drop(); }
});
