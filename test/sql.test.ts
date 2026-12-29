import { afterAll, beforeAll, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { SQL } from "bun";
import { type Ctx, put } from "../src/core/access";
import { acts, get, gets } from "../src/core/api";
import { bills } from "../src/core/bills";
import { cards } from "../src/core/diary";
import { type Db, nowAt, type Val } from "../src/core/kit";
import { demo } from "../src/core/seed";
import { items } from "../src/core/stock";
import { readSchema, translate } from "../src/server/sql";
import { schema } from "../src/server/store";
import { clinic, type Role } from "./help";

// The queries are written once and run on SQLite in the browser and on PostgreSQL on the server. A query that PostgreSQL would refuse fails here, with its file and the reason.

let c: Awaited<ReturnType<typeof clinic>>, q: SQL;
beforeAll(async () => { c = await clinic(); q = new SQL(c.at.url, { max: 1 }); });
afterAll(async () => { await q.close(); await c.stop(); });

/** All texts in a file that start like a query. A template comes back with its holes. */
function queries(code: string): string[][] {
  const out: string[][] = [];
  for (const m of code.matchAll(/(?<!unsafe\()(["`])\s*(?=(?:select|insert|update|delete) |with \w+ as \()/g)) {
    const quote = m[1], parts: string[] = [""], more = (x = "") => { parts.push(`${parts.pop() ?? ""}${x}`); };
    let i = (m.index ?? 0) + 1;
    for (; i < code.length && code[i] !== quote; i++) {
      if (code[i] === "\\") { more(code[++i]); continue; }
      if (quote === "`" && code.startsWith("${", i)) { let d = 0, tick = false; for (; i < code.length; i++) { if (code[i] === "`") tick = !tick; if (code[i] === "{") d++; if (code[i] === "}" && --d === 0) break; } parts.push(""); continue; }
      more(code[i]);
    }
    out.push(parts);
  }
  return out;
}
/** Asks PostgreSQL to read a query without running it. */
async function read(sql: string): Promise<string> {
  const marks = (sql.replace(/'[^']*'/g, "").match(/\?/g) ?? []).length;
  // A value whose kind PostgreSQL cannot guess is sent as a text or a number, so either may do.
  let say = "";
  for (const k of ["u", "t", "n"]) {
    let text: string;
    try { text = translate(sql, k.repeat(marks), schema.facts).text; } catch (e) { return (e as Error).message; }
    if (k === "u") text = text.replace(/(\$\d+)::text/g, "$1");
    try { await q.unsafe(`prepare look as ${text}`); await q.unsafe("deallocate look"); return ""; } catch (e) { say ||= (e as Error).message; }
  }
  return say;
}
// What can stand in a hole: a condition, a column, a table, a part of a list, or nothing.
const FILL = ["true", "p.tenant is null", "id", "name = ?", "leads", "name", "?", "0", "", "and true", "select 1"];
async function readParts(parts: string[]): Promise<string> {
  let say = "", tried = 0;
  const holes = parts.length - 1, go = async (fill: string[]): Promise<boolean> => {
    if (fill.length < holes) { for (const f of FILL) { if (await go([...fill, f])) return true; if (tried > 1500) return false; } return false; }
    tried++;
    const s = await read(parts.map((p, i) => p + (fill[i] ?? "")).join(""));
    if (!s) return true;
    // The most telling reason is the one that is not about the hole itself.
    if (!say || /syntax error|does not exist/.test(say)) say = s;
    return false;
  };
  return await go([]) ? "" : say;
}
test("PostgreSQL understands every query in src/core and src/server/app.ts", async () => {
  const bad: string[] = [];
  let n = 0;
  for (const f of [...readdirSync("src/core").filter((x) => x.endsWith(".ts")).map((x) => `src/core/${x}`), "src/server/app.ts"]) {
    const code = readFileSync(f, "utf8"), consts = new Map([...code.matchAll(/const ([A-Z]+) = "([^"]*)"/g)].map((m) => [m[1], m[2]]));
    // Names in capitals inside a query are pieces of the same file, so they go in as they are.
    const whole = (s: string): string => s.replace(/\$\{([A-Z]+)\}/g, (all, k: string) => (consts.has(k) ? whole(consts.get(k) ?? "") : all));
    for (const parts of queries(whole(code).replace("select %,", "select l.label as key,"))) { n++; const say = await readParts(parts); if (say) bad.push(`${f}: ${say}\n    ${parts.join("${...}").replace(/\s+/g, " ").slice(0, 300)}`); }
  }
  expect(n).toBeGreaterThan(250);
  if (bad.length) throw new Error(`These queries do not run on PostgreSQL. The rules are in docs/DATABASE.md.\n\n${bad.join("\n")}`);
}, 30_000);
test("PostgreSQL understands every condition that the core hands to bills, visits and stock", async () => {
  const heard: string[] = [], db: Db = { all: async (s) => { heard.push(s); return []; }, get: async (s) => { heard.push(s); return undefined; }, run: async () => 0, tx: async (f) => f(db) };
  const makers = { bills, cards, items } as Record<string, (c: Ctx, where: string) => Promise<unknown>>, bad: string[] = [];
  for (const f of readdirSync("src/core").filter((x) => x.endsWith(".ts"))) for (const m of readFileSync(`src/core/${f}`, "utf8").matchAll(/\b(bills|cards|items)\(c, (?:"([^"]+)"|`([^`]+)`)/g))
    for (const role of ["owner", "doctor", "tenant", "staff"] as Role[]) {
      heard.length = 0;
      await makers[m[1] ?? ""]?.({ db, now: nowAt(0), me: { id: 1, name: "", role } }, m[2] ?? (m[3] ?? "").replace(/\$\{by\}/g, "doctor").replace(/\$\{me[^}]*\}/g, "= 'Retail'").replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, "1"));
      for (const s of heard) { const say = await read(s); if (say) bad.push(`${f}: ${m[0]}: ${say}`); }
    }
  expect(bad).toEqual([]);
});
test("every read and every action answers every role on PostgreSQL, with a result or a refusal in words", async () => {
  // Good and bad numbers, so that each step gets as far as it can. What matters is that none breaks inside the database.
  const day = "2026-12-29", some = { patient: 1, service: 3, doctor: 2, date: day, from: "2026-12-01", to: day, q: "a_%\\", by: "doctor", all: true, promo: true, name: "Some Name", login: "some.name", role: "reception", mobile: "00000 12345", age: 30, gender: "F", source: "Google", notice: true, why: "A good reason", mode: "UPI", paise: 1000, qty: 1, start: 900, mins: 30, kind: "treatment", item: 8, area: "Face", skin: "No reaction", signer: "Some Name", signature: "M8 60 L30 10 L40 90 L62 44", lines: [{ kind: "service", ref: 1, qty: 1, name: "Sunscreen", dose: "Daily" }], checked: true, plan: 1, interest: "Skin", status: "contacted", motion: "calm", body: "A text that is long enough to be a consent text.", sessions: 4, days: 90, unit: "tube", reorder: 1, full: 5, buy: 100, expiry: "2028-01-01", no: "B-1", supplier: "Supplier", batch: 1, category: "Rent", what: "bills", as: "cancelled", angle: "Front", stage: "Before", data: "data:image/png;base64,aaaa", short: "Dr. Some", system: "modern", includes: [], tone: "coral", restock: true, yes: true, counted: 100, invoice: "INV-0201",
    appt: 1, allergies: ["Latex"], history: "None", agreed: true, result: "problem", note: "A longer note", say: "Coming in 10 minutes", today: false };
  const broken: string[] = [];
  const speak = console.error; console.error = (...x: unknown[]) => { broken.push(x.join(" ")); };
  try {
    for (const r of ["reception", "doctor", "tenant", "staff", "owner"] as Role[]) {
      const p = await c.signIn(r);
      for (const [kind, all] of [["get", gets], ["do", acts]] as const) for (const name of Object.keys(all)) for (const id of [1, 5, 21, "INV-0201", undefined]) { const a = await p.refused(kind, name, { ...some, ...(id === undefined ? {} : { id }), ...(name.startsWith("ask.") ? { to: "any" } : name === "expense.add" ? { kind: "expense" } : name === "item.save" ? { kind: "Retail" } : name === "stock.out" ? { kind: "adjust" } : /^visit\.(book|walkin)$/.test(name) ? { plan: null } : ["desk", "plan.set", "consent.refuse"].includes(name) && typeof id === "number" ? { appt: id } : {}) }); if (a.code === 500) broken.push(`${kind} ${name} as ${r}, id ${id}`); }
    }
  } finally { console.error = speak; }
  expect(broken).toEqual([]);
}, 60_000);

test("the browser's small database gives the same answers as PostgreSQL to every read", async () => {
  const raw = new (await (await import("sql.js/dist/sql-asm.js")).default()).Database(), d = await clinic(), now = d.app.now();
  const rows = (s: string, p: Val[]) => { const q = raw.prepare(s); try { q.bind(p); const out: Record<string, Val>[] = []; while (q.step()) out.push(q.getAsObject() as Record<string, Val>); return out; } finally { q.free(); } };
  const small: Db = { all: async (s, ...p) => rows(s, p) as never, get: async (s, ...p) => rows(s, p)[0] as never, run: async (s, ...p) => { raw.run(s, p); return Number(rows("select last_insert_rowid() as id", [])[0]?.["id"]); }, tx: async (f) => await f(small) };
  try {
    raw.exec(readFileSync("src/core/schema.sql", "utf8")); await demo(small, now, (p) => p); await put(small, "backupPass", "x"); await put(small, "shift", 0);
    const i = { patient: 3, service: 3, doctor: 2, date: now.date, from: "2026-12-01", to: now.date, q: "a", by: "doctor", all: true, kind: "treatment" };
    for (const [id, role] of [[1, "owner"], [2, "doctor"], [4, "reception"], [5, "staff"], [3, "tenant"]] as [number, Role][]) for (const name of Object.keys(gets)) for (const of of [3, 8, "INV-0230"]) {
      const ask = (db: Db) => get(name, { db, now, me: { id, name: "", role } }, { ...i, id: of }).then((v) => JSON.parse(JSON.stringify(v ?? null)) as unknown, (e: Error) => e.message);
      expect([name, role, of, await ask(small)]).toEqual([name, role, of, await ask(d.app.db)]);
    }
  } finally { raw.close(); await d.stop(); }
}, 30_000);

const say = (sql: string, kinds = "") => translate(sql, kinds, schema.facts).text;
test("the small differences are turned into PostgreSQL's words", () => {
  expect(say("select user, date from sessions where user = ? and note = ?", "n0")).toBe('select "user" , date from sessions where "user" = $1::bigint and note = null');
  expect(say("select r.name as roomName from rooms r where name like ? or name not like '%' || ? order by x, id desc, y desc", "tt")).toBe(`select r.name as "roomName" from rooms r where name ilike $1::text escape '' or name not ilike '%' || $2::text escape '' order by x nulls first, id desc, y desc nulls last`);
  expect(say("insert or ignore into leads (name) values (?)", "t")).toBe("insert into leads ( name ) values ( $1::text ) on conflict do nothing returning id");
  expect(say("select ifnull(sum(a), 0) from t where b is not distinct from ? limit ?", "tn")).toBe("select coalesce ( cast ( sum ( a ) as bigint ) , 0 ) from t where b is not distinct from $1::text limit $2::bigint");
  expect(say("select a.id, u.name from audit a left join users u on u.id = a.who order by u.name, a.id desc")).toBe("select a.id , u.name from audit a left join users u on u.id = a.who order by u.name nulls first, a.id desc");
  expect(say("select 'who? it''s -- me' from t -- a note with a ?")).toBe("select 'who? it''s -- me' from t");
});
test("what the two databases read differently is refused with a hint", () => {
  for (const [sql, hint, kinds = ""] of [
    ["select date('now')", "c.now"], ["select * from t where a is ?", "is not distinct from", "t"], ["insert or replace into t (a) values (1)", "on conflict"], ["select max(a, b) from t", "case when"], ["select rowid from t", "column id"], ["select group_concat(a) from t", "string_agg"],
    ["select cast(a as integer) from t", "cast(x as text)"], ["select avg(a) from t", "divide in the app"], ["insert into t values (1)", "Name the columns"], ["select 1; select 2", "One statement"], ["select a from t limit 5, 10", "offset"], ["select a from t where b = 1.5", "whole numbers"],
    ["pragma foreign_keys", "does not run"], ["select a from t where a glob 'x*'", "like"], ["select json_extract(a, '$.b') from t", "json_extract()"], ["select a -> 'b' from t", "in the app"], ["select a from t where a = $1", "Values go in as ?"],
  ] as [string, string, string?][]) expect(() => say(sql, kinds)).toThrow(hint);
  expect(() => say("select a from t where a = ?")).toThrow("more ? than values");
  const table = (cols: string, end = ") strict;") => () => readSchema(`create table if not exists t (${cols}${end}`);
  expect(table("id integer primary key, a real")).toThrow("must be integer or text"); expect(table("id integer primary key, end text")).toThrow("cannot be called"); expect(table("id integer primary key", ");")).toThrow("strict");
});
test("the browser gets nothing of the server's database code", () => {
  for (const d of ["src/core", "src/demo", "src/web", "src/content"]) for (const f of readdirSync(d).filter((x) => /\.tsx?$/.test(x))) expect([f, /from "[^"]*server\/|from "bun(:sqlite)?"/.test(readFileSync(`${d}/${f}`, "utf8"))]).toEqual([f, false]);
});
