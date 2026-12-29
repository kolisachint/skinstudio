import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { closeSync, fstatSync, mkdirSync, openSync, readSync, renameSync, rmSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import type { Db, Val } from "../core/kit";
import { numbers, type Raw, REPLACED, schema, type Store } from "./store";

// Backups: every table as lines of text, encrypted while it is written, so nothing readable ever lies on the disk. Photos are inside.
// A restore replaces everything in one go or not at all, and the record of who did what only grows.

/** Rows of one table, a piece at a time. */
export interface Piece { table: string; cols: string[]; rows: Val[][] }
// Sessions, wrong tries and the list of backups belong to this server and stay out.
const HOME = new Set(["sessions", "tries", "backups"]), PIECE = 1 << 20;
const SAVED = [...schema.tables].map((t) => ({ name: t.name, cols: t.cols })).filter((t) => !HOME.has(t.name)).sort((a, b) => Number(b.name === "audit") - Number(a.name === "audit"));

// ---------- the file ----------
// A file is: the mark, 16 bytes of salt, 12 bytes of start value, the encrypted lines, 16 bytes of proof.
const MARK = Buffer.from("SKINST02"), HEAD = 36, TAIL = 16;
const key = (pass: string, salt: Uint8Array) => scryptSync(pass, salt, 32, { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
export class BadBackup extends Error {}
/** Writes an encrypted copy of one moment, piece by piece, while people keep working. Returns its size. */
export async function backup(db: Store, to: string, pass: string, demo: boolean): Promise<number> {
  mkdirSync(dirname(to), { recursive: true });
  const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(pass, salt), iv), f = openSync(`${to}.part`, "w", 0o600);
  let open = true;
  try {
    for (const x of [MARK, salt, iv]) writeSync(f, x);
    const line = (v: unknown) => writeSync(f, c.update(`${JSON.stringify(v)}\n`)), count: Record<string, number> = {};
    line({ skinstudio: 2, demo });
    await db.still(async (q) => {
      for (const t of SAVED) {
        count[t.name] = 0;
        line({ table: t.name, cols: t.cols.map((x) => x.name) });
        // Photos are large, so tables with long rows come in smaller pieces.
        const size = ([...await q.unsafe(`select coalesce(max(octet_length(x::text)), 0) as n from ${t.name} x`) as { n: number }[]][0]?.n ?? 0), step = Math.max(1, Math.min(2000, Math.floor((8 * PIECE) / (Number(size) + 1))));
        await q.unsafe(`declare piece no scroll cursor for select ${t.cols.map((x) => `"${x.name}"`).join(", ")} from ${t.name}${t.cols.some((x) => x.identity) ? " order by id" : ""}`);
        for (;;) {
          const rows = [...await q.unsafe(`fetch ${step} from piece`) as Record<string, unknown>[]];
          for (const r of rows) line(t.cols.map((x) => { const v = r[x.name]; return typeof v === "bigint" ? Number(v) : v; }));
          count[t.name] = (count[t.name] ?? 0) + rows.length;
          if (rows.length < step) break;
        }
        await q.unsafe("close piece");
      }
    });
    line({ end: count });
    writeSync(f, c.final()); writeSync(f, c.getAuthTag());
    const size = fstatSync(f).size;
    closeSync(f); open = false; renameSync(`${to}.part`, to);
    return size;
  } finally { if (open) { closeSync(f); rmSync(`${to}.part`, { force: true }); } }
}
/** Opens a backup and hands out its rows. The last step proves that nobody changed it, so nothing counts before this ends. */
async function* read(from: string, pass: string): AsyncGenerator<{ demo: boolean } | Piece> {
  const f = openSync(from, "r"), size = fstatSync(f).size, head = Buffer.alloc(HEAD), tail = Buffer.alloc(TAIL);
  try {
    readSync(f, head, 0, HEAD, 0);
    if (head.subarray(0, 8).equals(Buffer.from("SKINST01"))) throw new BadBackup("This backup is from the older app, which kept its data in one file. Restore it there, then bring that file over with the command \"copy\".");
    if (size < HEAD + TAIL || !head.subarray(0, 8).equals(MARK)) throw new BadBackup("This is not a backup of the clinic app.");
    readSync(f, tail, 0, TAIL, size - TAIL);
    const d = createDecipheriv("aes-256-gcm", key(pass, head.subarray(8, 24)), head.subarray(24, HEAD)), buf = Buffer.alloc(PIECE), count: Record<string, number> = {};
    d.setAuthTag(tail);
    let rest: Buffer[] = [], now: Piece | null = null, bytes = 0, end: Record<string, number> | null = null, first = true;
    const take = function* (l: string): Generator<{ demo: boolean } | Piece> {
      const v = JSON.parse(l) as Val[] | { skinstudio?: number; demo?: boolean; table?: string; cols?: string[]; end?: Record<string, number> };
      if (Array.isArray(v)) {
        if (!now || v.length !== now.cols.length) throw new Error("row");
        now.rows.push(v); bytes += l.length; count[now.table] = (count[now.table] ?? 0) + 1;
        if (bytes > PIECE || now.rows.length >= 2000) { yield now; now = { ...now, rows: [] }; bytes = 0; }
        return;
      }
      if (now?.rows.length) yield now;
      now = null; bytes = 0;
      if (first) { if (v.skinstudio !== 2) throw new BadBackup("This backup comes from a newer version of the app. Update the app first."); first = false; yield { demo: v.demo === true }; }
      else if (v.end) end = v.end;
      else if (v.table && v.cols) {
        const t = SAVED.find((x) => x.name === v.table);
        if (!t || v.cols.some((c) => !t.cols.some((x) => x.name === c))) throw new BadBackup("This backup comes from a newer version of the app. Update the app first.");
        now = { table: v.table, cols: v.cols, rows: [] }; count[v.table] = 0;
      }
    };
    try {
      for (let at = HEAD; at < size - TAIL;) {
        const n = readSync(f, buf, 0, Math.min(PIECE, size - TAIL - at), at), part = d.update(buf.subarray(0, n));
        at += n;
        let from = 0;
        for (let k = part.indexOf(10); k >= 0; k = part.indexOf(10, from)) { yield* take(Buffer.concat([...rest, part.subarray(from, k)]).toString("utf8")); rest = []; from = k + 1; }
        rest.push(Buffer.from(part.subarray(from)));
        await new Promise(setImmediate); // Others get their turn.
      }
      d.final();
    } catch (e) { throw e instanceof BadBackup ? e : new BadBackup("The backup password is wrong, or the file is damaged."); }
    if (!end || JSON.stringify(end) !== JSON.stringify(count)) throw new BadBackup("The data inside this backup is damaged.");
  } finally { closeSync(f); }
}
export interface Inside { patients: number; invoices: number; demo: boolean; users: Map<number, { role: string; active: boolean }> }
/** Opens a whole backup, proves that it is unchanged and counts what is inside. Throws in plain words when it is not. */
export async function check(from: string, pass: string): Promise<Inside> {
  const out: Inside = { patients: 0, invoices: 0, demo: false, users: new Map() };
  for await (const p of read(from, pass)) {
    if (!("table" in p)) { out.demo = p.demo; continue; }
    if (p.table === "patients") out.patients += p.rows.length;
    if (p.table === "invoices") out.invoices += p.rows.length;
    if (p.table === "users") for (const r of p.rows) { const v = (c: string) => r[p.cols.indexOf(c)]; out.users.set(Number(v("id")), { role: String(v("role")), active: v("active") === 1 }); }
  }
  return out;
}
export async function* rows(from: string, pass: string): AsyncGenerator<Piece> { for await (const p of read(from, pass)) if ("table" in p) yield p; }

// ---------- putting data in ----------
async function load(q: Raw, into: string, p: Piece): Promise<void> {
  const t = SAVED.find((x) => x.name === p.table), of = (c: string) => t?.cols.find((x) => x.name === c)?.make.startsWith("bigint") ? "::bigint" : "";
  if (p.rows.length) await q.unsafe(`insert into ${into} (${p.cols.map((c) => `"${c}"`).join(", ")}) select ${p.cols.map((c, i) => `(r->>${i})${of(c)}`).join(", ")} from json_array_elements($1::text::json) r`, [JSON.stringify(p.rows)]);
}
const LINE = "at, who, act, what, patient";
/** The record is never emptied: lines that this database does not have yet are added after its own, in their order. */
async function join(q: Raw): Promise<void> {
  const n = (t: string) => `(select id, ${LINE}, row_number() over (partition by ${LINE} order by id) k from ${t})`;
  await q.unsafe(`insert into audit (${LINE}) select i.at, i.who, i.act, i.what, i.patient from ${n("coming")} i left join ${n("audit")} a on a.at = i.at and a.act = i.act and a.what = i.what and a.k = i.k and a.who is not distinct from i.who and a.patient is not distinct from i.patient where a.id is null order by i.id`);
}
/** Puts other data in place of what is here, all or nothing. `last` finishes the job in the same step. The record's own lines must come first. */
export async function replace(db: Store, from: AsyncIterable<Piece>, line: { at: string; who: number | null; act: string; what: string }, last: (t: Db) => Promise<void> = async () => {}): Promise<void> {
  try { await db.change(async (q, t) => {
    await q.unsafe("set constraints all deferred");
    await q.unsafe("create temporary table coming (like audit) on commit drop");
    let emptied = false;
    const empty = async () => { if (emptied) return; emptied = true; await join(q); await q.unsafe("select clinic_replace($1::text, $2::bigint, $3::text, $4::text)", [line.at, line.who, line.act, line.what]); };
    for await (const p of from) {
      if (p.table === "audit") { if (emptied) throw new BadBackup("The data inside this backup is damaged."); await load(q, "coming", p); } else { await empty(); if (REPLACED.includes(p.table)) await load(q, p.table, p); }
    }
    await empty();
    await numbers(q);
    await last(t);
  }); } catch (e) { throw /^23/.test((e as { errno?: string }).errno ?? "") ? new BadBackup("The data does not fit together, so nothing was changed.") : e; }
}
