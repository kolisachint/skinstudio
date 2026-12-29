import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { type Db, nowAt, plural, type Val } from "../core/kit";
import { type Piece, replace } from "./backup";
import { openStore, schema, Trouble } from "./store";

// One time only: brings a clinic over from the file that the first version of the app kept its data in. The file itself stays as it is.

async function* pieces(d: Database): AsyncGenerator<Piece> {
  const names = schema.tables.map((t) => t.name).filter((t) => !["sessions", "tries", "backups"].includes(t));
  for (const table of ["audit", ...names.filter((t) => t !== "audit")]) {
    const old = (d.query(`pragma table_info(${table})`).all() as { name: string }[]).map((c) => c.name), known = schema.tables.find((t) => t.name === table)?.cols ?? [];
    const lost = old.filter((c) => !known.some((k) => k.name === c));
    if (lost.length) throw new Trouble(`The file has ${table}.${lost.join(", ")}, which this version of the app does not know.`);
    if (!old.length) continue;
    let rows: Val[][] = [], size = 0;
    for (const r of d.query(`select ${old.map((c) => `"${c}"`).join(", ")} from ${table} order by rowid`).iterate() as Iterable<Record<string, Val>>) {
      const row = old.map((c) => r[c] ?? null);
      rows.push(row); size += row.reduce<number>((n, v) => n + String(v).length, 0);
      if (size > 1 << 20 || rows.length >= 2000) { yield { table, cols: old, rows }; rows = []; size = 0; }
    }
    if (rows.length) yield { table, cols: old, rows };
  }
}
export async function copy(file: string, url: string | undefined): Promise<{ patients: number; invoices: number }> {
  if (!existsSync(file)) throw new Trouble(`There is no file ${file}.`);
  const d = new Database(file, { readonly: true });
  let db: Awaited<ReturnType<typeof openStore>> | null = null;
  try {
    const n = (t: string) => { try { return (d.query(`select count(*) n from ${t}`).get() as { n: number }).n; } catch { throw new Trouble(`${file} is not a clinic file of the older app.`); } };
    const got = { patients: n("patients"), invoices: n("invoices") };
    if (d.query("select 1 from settings where key = 'demo' and value = 'true'").get()) throw new Trouble("This file holds the demo, not a clinic.");
    db = await openStore(url);
    if (await db.get("select 1 from users")) throw new Trouble("The database holds a clinic already. Copy into an empty one.");
    // The money and the stock must be the same on both sides, or nothing is copied.
    const SUMS = ["select coalesce(sum(paise), 0) n from payments", "select coalesce(sum(qty * paise - discount), 0) n from lines", "select coalesce(sum(credit), 0) n from invoices", "select coalesce(sum(qty), 0) n from batches", ...["patients", "appts", "treatments", "rx", "consents", "photos", "invoices", "payments", "moves"].map((t) => `select count(*) n from ${t}`)];
    await replace(db, pieces(d), { at: nowAt(Date.now()).at, who: null, act: "restore", what: `Brought over ${plural(got.patients, "patient")} and ${plural(got.invoices, "bill")} from the older app` }, async (t: Db) => {
      for (const s of SUMS) if ((await t.get<{ n: number }>(s))?.n !== (d.query(s).get() as { n: number }).n) throw new Trouble(`The two sides differ, so nothing was copied: ${s}`);
    });
    return got;
  } finally { d.close(); await db?.close(); }
}
