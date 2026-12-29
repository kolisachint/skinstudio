import { Database } from "bun:sqlite";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readSync, renameSync, rmSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import schema from "../core/schema.sql" with { type: "text" };
import type { Db, Val } from "../core/kit";

// The database file, and its encrypted copies. This is the only place that knows which database it is.

export interface Store extends Db {
  /** Nobody else reads or writes while this runs. For a restore, which swaps the file. */
  alone<T>(f: () => Promise<T>): Promise<T>;
  /** Copies the whole database to a new file. */
  copy(to: string): void;
  close(): void;
}
const TUNE = "pragma busy_timeout = 4000; pragma cache_size = -8000; pragma temp_store = memory; pragma trusted_schema = off";
/** SQLite behind the same door as any other database. Changes run one after another; reads see only finished changes. */
export function openStore(path: string): Store {
  mkdirSync(dirname(path), { recursive: true });
  const w = new Database(path, { create: true });
  w.exec(`pragma journal_mode = wal; pragma synchronous = full; pragma foreign_keys = on; ${TUNE}`);
  w.exec(String(schema));
  const r = new Database(path, { readonly: true });
  r.exec(TUNE);
  let line: Promise<unknown> = Promise.resolve();
  const alone = <T>(f: () => Promise<T>): Promise<T> => { const next = line.then(f, f); line = next.catch(() => {}); return next; };
  const via = (d: Database) => ({
    all: async (sql: string, ...p: Val[]) => d.query(sql).all(...p) as never,
    get: async (sql: string, ...p: Val[]) => (d.query(sql).get(...p) ?? undefined) as never,
  });
  const run = async (sql: string, ...p: Val[]) => Number(w.query(sql).run(...p).lastInsertRowid);
  const inside: Db = { ...via(w), run, tx: (f) => f(inside) };
  return {
    ...via(r), run: (sql, ...p) => alone(() => run(sql, ...p)), alone,
    tx: (f) => alone(async () => {
      w.exec("begin immediate");
      try { const out = await f(inside); w.exec("commit"); return out; } catch (e) { w.exec("rollback"); throw e; }
    }),
    copy: (to) => { r.query("vacuum into ?").run(to); },
    close: () => { r.close(); w.exec("pragma wal_checkpoint(truncate)"); w.close(); },
  };
}

// A backup is: the mark, 16 bytes of salt, 12 bytes of start value, the encrypted database, 16 bytes of proof.
const MARK = Buffer.from("SKINST01"), CHUNK = 1 << 20;
const key = (pass: string, salt: Uint8Array) => scryptSync(pass, salt, 32, { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
/** Writes an encrypted copy piece by piece, so a large clinic needs little memory. Returns its size. */
export function backup(db: Store, to: string, pass: string): number {
  mkdirSync(dirname(to), { recursive: true });
  const plain = `${to}.plain`;
  rmSync(plain, { force: true });
  try {
    db.copy(plain);
    const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(pass, salt), iv), a = openSync(plain, "r"), b = openSync(`${to}.part`, "w", 0o600), buf = Buffer.alloc(CHUNK);
    try {
      writeSync(b, MARK); writeSync(b, salt); writeSync(b, iv);
      for (let n = readSync(a, buf); n > 0; n = readSync(a, buf)) writeSync(b, c.update(buf.subarray(0, n)));
      writeSync(b, c.final()); writeSync(b, c.getAuthTag());
      return fstatSync(b).size;
    } finally { closeSync(a); closeSync(b); renameSync(`${to}.part`, to); }
  } finally { rmSync(plain, { force: true }); }
}
export class BadBackup extends Error {}
/** Decrypts a backup to a new file and proves that it is whole. Throws in plain words when it is not. */
export function unpack(from: string, to: string, pass: string): { patients: number; invoices: number } {
  const a = openSync(from, "r"), size = fstatSync(a).size, head = Buffer.alloc(36), tail = Buffer.alloc(16);
  try {
    if (size < 52) throw new BadBackup("This is not a backup of the clinic app.");
    readSync(a, head, 0, 36, 0); readSync(a, tail, 0, 16, size - 16);
    if (!head.subarray(0, 8).equals(MARK)) throw new BadBackup("This is not a backup of the clinic app.");
    const d = createDecipheriv("aes-256-gcm", key(pass, head.subarray(8, 24)), head.subarray(24, 36)), b = openSync(to, "w", 0o600), buf = Buffer.alloc(CHUNK);
    d.setAuthTag(tail);
    try {
      for (let at = 36; at < size - 16;) { const n = readSync(a, buf, 0, Math.min(CHUNK, size - 16 - at), at); writeSync(b, d.update(buf.subarray(0, n))); at += n; }
      d.final();
    } catch { throw new BadBackup("The backup password is wrong, or the file is damaged."); } finally { closeSync(b); }
  } catch (e) { rmSync(to, { force: true }); throw e; } finally { closeSync(a); }
  const db = new Database(to);
  try {
    const ok = db.query("pragma integrity_check").get() as { integrity_check: string } | null, broken = db.query("pragma foreign_key_check").all();
    if (ok?.integrity_check !== "ok" || broken.length) throw new BadBackup("The data inside this backup is damaged.");
    const n = (t: string) => (db.query(`select count(*) n from ${t}`).get() as { n: number }).n;
    return { patients: n("patients"), invoices: n("invoices") };
  } catch (e) { db.close(); wipe(to); throw e instanceof BadBackup ? e : new BadBackup("This is not a backup of the clinic app."); } finally { db.close(); }
}
export function wipe(path: string): void { for (const x of ["", "-wal", "-shm"]) rmSync(path + x, { force: true }); }
export { existsSync };
