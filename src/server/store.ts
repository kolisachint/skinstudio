import { SQL } from "bun";
import schemaText from "../core/schema.sql" with { type: "text" };
import type { Db, Row, Val } from "../core/kit";
import { BadSql, readSchema, type Said, type Schema, translate } from "./sql";

// The clinic's data in PostgreSQL, behind the same door as the demo's small database. Only the files in src/server know which database it is.
// Two logins: the owner makes the tables (`makeTables`), and the app works with a login that can add to the record but never change or empty it.

/** Something is wrong with the set-up. The message says in plain words what to do. */
export class Trouble extends Error {}
/** One connection, for PostgreSQL's own words. */
export interface Raw { unsafe(sql: string, p?: unknown[]): PromiseLike<unknown> }
export interface Store extends Db {
  /** Like tx, with the connection itself. For a restore. */
  change<T>(f: (q: Raw, db: Db) => Promise<T>): Promise<T>;
  /** Reads everything as it is at one moment, while others keep working. For a backup. */
  still<T>(f: (q: Raw) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export const schema: Schema = readSchema(String(schemaText));
/** One change runs at a time, also with a second copy of the server. PostgreSQL holds this lock until the change is over. */
const LOCK = 5_411_009;

// ---------- the connection ----------
function place(url: string | undefined, what: string): URL {
  let u: URL | null = null;
  try { u = new URL(url ?? ""); } catch { /* the next line says it */ }
  if (!url) throw new Trouble(`${what} is not set. It says where the database is, for example postgres://skin_app:password@localhost:5432/clinic. docs/HOSTING.md shows how to make one.`);
  if (!u || !/^postgres(ql)?:$/.test(u.protocol) || u.pathname.length < 2) throw new Trouble(`${what} is not an address of a database. It looks like postgres://login:password@localhost:5432/clinic.`);
  return u;
}
const connect = (url: string, max: number, more: Record<string, string> = {}): SQL =>
  // Quiet connections close by themselves, which also frees what PostgreSQL keeps for them.
  new SQL(url, { max, bigint: true, idleTimeout: 120, connectionTimeout: 10, connection: { application_name: "skinstudio", jit: "off", lock_timeout: "20000", ...more } });
interface PgError extends Error { code?: string; errno?: string }
/** Says why the database cannot be used. Never shows the password. */
function trouble(e: unknown, u: URL, what: string): Error {
  if (!(e instanceof Error) || e instanceof Trouble || e instanceof BadSql) return e as Error;
  const { code = "", errno = "" } = e as PgError, login = decodeURIComponent(u.username), base = u.pathname.slice(1);
  if (errno === "28P01" || errno === "28000") return new Trouble(`The database refused the login "${login}" in ${what}. Check the name and the password.`);
  if (errno === "3D000") return new Trouble(`There is no database called "${base}" (${what}). Make it first. docs/HOSTING.md shows how.`);
  if (/CONNECTION|TIMEOUT|REFUSED|ENOTFOUND|FailedToOpen/i.test(code)) return new Trouble(`No PostgreSQL answers at ${u.host} (${what}). Is it running, and is the address right?`);
  return e;
}

// ---------- the tables ----------
const text = (s: string): string => `'${s.replaceAll("'", "''")}'`;
/** Everything but the record and the list of backups, which both outlive a restore. */
const REPLACED = schema.tables.map((t) => t.name).filter((t) => t !== "audit" && t !== "backups");
/** Refuses. Only the functions of the owner below get past it, and the record opens for the demo alone. */
const REFUSE = `create or replace function refuse() returns trigger language plpgsql as $f$ begin
  if current_setting('skin.replacing', true) in ('demo', case when tg_table_name = 'audit' then 'demo' else 'yes' end) and current_user = (select tableowner from pg_tables where schemaname = tg_table_schema and tablename = tg_table_name) then return coalesce(new, old); end if;
  raise exception '%', tg_argv[0]; end $f$`;
const inOwn = (space: string) => `security definer set search_path = ${space}, pg_temp`;
/** Empties the clinic for a restore, and writes down that it happened. The app cannot do one without the other. */
const REPLACE = (space: string) => `create or replace function clinic_replace(at text, who bigint, act text, what text) returns void language plpgsql ${inOwn(space)} as $f$ begin
  if coalesce(what, '') = '' then raise exception 'Say why the data is replaced'; end if;
  perform set_config('skin.replacing', 'yes', true); truncate ${REPLACED.join(", ")}; perform set_config('skin.replacing', '', true);
  insert into audit (at, who, act, what) values (at, who, act, what); end $f$`;
/** Exists only in a database that was made for the demo. */
const WIPE = (space: string) => `create or replace function demo_wipe() returns void language plpgsql ${inOwn(space)} as $f$ begin
  perform set_config('skin.replacing', 'demo', true); truncate audit, backups, ${REPLACED.join(", ")}; perform set_config('skin.replacing', '', true); end $f$`;

const all = async <T>(q: Raw, sql: string, p?: unknown[]): Promise<T[]> => [...await q.unsafe(sql, p) as T[]];
/** What is missing in the database, as statements. A later version of the app adds its tables and columns this way. */
async function missing(q: Raw, demo: boolean): Promise<string[]> {
  const have = new Map((await all<{ k: string; on: string; n: string; said: string | null; must: boolean }>(q, `with s as (select current_schema()::regnamespace::oid as id)
    select 'column' k, c.relname::text "on", a.attname::text n, col_description(c.oid, a.attnum) said, a.attnotnull and not a.atthasdef and a.attidentity = '' must from pg_class c join s on c.relnamespace = s.id join pg_attribute a on a.attrelid = c.oid where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
    union all select 'constraint', c.relname, k.conname, obj_description(k.oid, 'pg_constraint'), false from pg_constraint k join pg_class c on c.oid = k.conrelid join s on c.relnamespace = s.id
    union all select 'index', c.relname, i.relname, obj_description(i.oid, 'pg_class'), false from pg_index x join pg_class i on i.oid = x.indexrelid join pg_class c on c.oid = x.indrelid join s on c.relnamespace = s.id
    union all select 'trigger', c.relname, g.tgname, obj_description(g.oid, 'pg_trigger'), false from pg_trigger g join pg_class c on c.oid = g.tgrelid join s on c.relnamespace = s.id where not g.tgisinternal
    union all select 'function', '', p.proname, obj_description(p.oid, 'pg_proc'), false from pg_proc p join s on p.pronamespace = s.id`)).map((x) => [`${x.k} ${x.on} ${x.n}`, x]));
  const plain = (s: string) => s.replaceAll('"', ""), out: string[] = [], space = (await all<{ s: string }>(q, "select quote_ident(current_schema()) s"))[0]?.s ?? "public";
  const functions: [string, string, string][] = [["refuse", "", REFUSE], ["clinic_replace", "text, bigint, text, text", REPLACE(space)], ...(demo ? [["demo_wipe", "", WIPE(space)] as [string, string, string]] : [])], late: string[] = [];
  for (const [n, takes, make] of functions) if (have.get(`function  ${n}`)?.said !== make) (n === "refuse" ? out : late).push(make, `comment on function ${n}(${takes}) is ${text(make)}`);
  for (const t of schema.tables) {
    const is = (c: string) => have.get(`column ${plain(t.name)} ${c}`), fresh = !t.cols.some((c) => is(c.name));
    if (fresh) out.push(`create table ${t.name} (${t.cols.map((c) => `"${c.name}" ${c.make}`).join(", ")}${t.key ? `, ${t.key}` : ""})`);
    for (const c of t.cols) {
      const old = is(c.name), at = `${t.name}."${c.name}"`;
      if (old?.said === c.make) continue;
      if (old) throw new Trouble(`The column ${plain(at)} was "${old.said ?? "made by hand"}" and is now "${c.make}". The app adds columns by itself but never changes one. docs/DATABASE.md says what to do.`);
      if (!fresh) { if (!c.easy) throw new Trouble(`The new column ${plain(at)} needs a default, because the table has rows already.`); out.push(`alter table ${t.name} add column "${c.name}" ${c.make}`); }
      out.push(`comment on column ${at} is ${text(c.make)}`);
    }
    // A column that the app no longer writes must not stop it from adding rows.
    if (!fresh) for (const x of have.values()) if (x.k === "column" && x.on === plain(t.name) && x.must && !t.cols.some((c) => c.name === x.n)) out.push(`alter table ${t.name} alter column "${x.n}" drop not null`);
  }
  for (const p of [...schema.parts].sort((a, b) => Number(a.last) - Number(b.last))) {
    const old = have.get(`${p.kind} ${p.on} ${p.name}`), on = `"${p.on}"`;
    if (old?.said === p.make) continue;
    if (old) out.push(p.kind === "constraint" ? `alter table ${on} drop constraint ${p.name}` : p.kind === "index" ? `drop index ${p.name}` : `drop trigger ${p.name} on ${on}`);
    out.push(p.make, `comment on ${p.kind} ${p.name}${p.kind === "index" ? "" : ` on ${on}`} is ${text(p.make)}`);
  }
  return [...out, ...late];
}
async function fits(q: Raw): Promise<void> {
  const v = (await all<{ v: number; e: string }>(q, "select current_setting('server_version_num')::int v, current_setting('server_encoding') e"))[0];
  if (!v || v.v < 160_000) throw new Trouble("The app needs PostgreSQL 16 or newer.");
  if (v.e !== "UTF8") throw new Trouble(`The database keeps text as ${v.e}. Make it again with encoding 'UTF8' and template template0.`);
}
const demoIn = async (q: Raw): Promise<boolean | null> => (await all<{ t: boolean }>(q, "select to_regclass('settings') is not null and to_regclass('rooms') is not null t"))[0]?.t && (await all(q, "select 1 from rooms limit 1")).length ? (await all(q, "select 1 from settings where key = 'demo' and value = 'true'")).length > 0 : null;
const MIXED = (demo: boolean) => new Trouble(demo ? "This database holds a real clinic. The demo empties its database every day, so it needs one of its own." : "This database holds the demo. A real clinic needs a database of its own.");
/** Makes or completes the tables with the owner's login, and says what the app's login may do. Safe to run again. All or nothing. */
export async function makeTables(o: { owner?: string | undefined; url?: string | undefined; demo?: boolean }): Promise<{ steps: number }> {
  const u = place(o.owner, "DATABASE_OWNER_URL"), app = decodeURIComponent(place(o.url, "DATABASE_URL").username), demo = o.demo ?? false, s = connect(u.href, 1, { client_min_messages: "warning" });
  if (!app || app === decodeURIComponent(u.username)) throw new Trouble("DATABASE_URL and DATABASE_OWNER_URL use the same login. The app needs one of its own, so that it can never change the record.");
  try {
    await fits(s);
    return await s.begin(async (q) => {
      await q.unsafe(`select pg_advisory_xact_lock(${LOCK})`);
      if (await demoIn(q) === !demo) throw MIXED(demo);
      const steps = await missing(q, demo), to = `"${app.replaceAll('"', '""')}"`, tables = schema.tables.map((t) => t.name).join(", ");
      const here = (await all<{ s: string; d: string }>(q, "select quote_ident(current_schema()) s, quote_ident(current_database()) d"))[0];
      await q.unsafe([...steps, `revoke all on ${tables} from public, ${to}`, `grant usage on schema ${here?.s} to ${to}`, `grant temporary on database ${here?.d} to ${to}`,
        `grant select, insert, update, delete on ${tables} to ${to}`, `revoke update, delete on audit from ${to}`, `grant usage, select, update on all sequences in schema ${here?.s} to ${to}`,
        ...["clinic_replace(text, bigint, text, text)", ...(demo ? ["demo_wipe()"] : [])].flatMap((f) => [`revoke all on function ${f} from public`, `grant execute on function ${f} to ${to}`]),
        ...(demo ? [] : ["drop function if exists demo_wipe()"])].join(";\n"));
      return { steps: steps.length };
    });
  } catch (e) { throw trouble(e, u, "DATABASE_OWNER_URL"); } finally { await s.close(); }
}
/** Numbers of new rows go on after the highest one, and never back, so a number is not given twice. `from` starts again at 1, for an empty database. */
export async function numbers(q: Raw, from = false): Promise<void> {
  for (const t of schema.tables) if (t.cols.some((c) => c.identity)) {
    const s = `pg_get_serial_sequence('${t.name}', 'id')`;
    await q.unsafe(from ? `select setval(${s}, 1, false)` : `select setval(${s}, greatest((select coalesce(max(id), 0) from ${t.name}), (select case when is_called then last_value else last_value - 1 end from ${t.name.replaceAll('"', "")}_id_seq)) + 1, false)`);
  }
}

// ---------- the app's queries ----------
const said = new Map<string, Said>();
const send = async (q: Raw, sql: string, p: Val[]): Promise<{ rows: Row[]; how: Said }> => {
  const kinds = p.map((v) => { if (v === null) return "0"; if (typeof v === "string") return "t"; if (Number.isSafeInteger(v)) return "n"; throw new BadSql(`Only texts, whole numbers and null go into the database, not ${String(v)}: ${sql}`); }).join(""), k = `${kinds} ${sql}`;
  let how = said.get(k);
  if (!how) { try { how = translate(sql, kinds, schema.facts); } catch (e) { throw e instanceof BadSql ? new BadSql(`${e.message} In: ${sql}`) : e; } if (said.size > 3000) said.clear(); said.set(k, how); }
  // PostgreSQL cannot keep the invisible sign 0 in a text.
  const values = how.use.map((i) => { const v = p[i]; return typeof v === "string" && v.includes("\0") ? v.replaceAll("\0", "") : v; });
  try { return { rows: [...await q.unsafe(how.text, values) as Row[]], how }; } catch (e) {
    const { errno = "", message } = e as PgError;
    if (errno === "42501" && /\baudit\b/.test(message)) throw Object.assign(new Error("The record cannot be changed or deleted"), { errno });
    if (/^(42|22|0A)/.test(errno)) throw Object.assign(new Error(`PostgreSQL does not accept this query: ${message}. It keeps numbers, texts and yes-or-no apart, see docs/DATABASE.md. In: ${sql}`), { errno });
    throw e;
  }
};
/** Yes and no become 1 and 0, and large whole numbers plain ones, as the app knows them. */
const tidy = (r: Record<string, unknown>): Row => {
  for (const k in r) {
    const v = r[k];
    if (typeof v === "bigint") { r[k] = Number(v); if (!Number.isSafeInteger(r[k])) throw new BadSql(`${k} is too large a number.`); }
    else if (typeof v === "boolean") r[k] = v ? 1 : 0;
    else if (typeof v !== "string" && typeof v !== "number" && v !== null) throw new BadSql(`${k} is neither a text nor a whole number.`);
  }
  return r as Row;
};
const via = (q: Raw) => ({
  all: async (sql: string, ...p: Val[]) => (await send(q, sql, p)).rows.map(tidy) as never,
  get: async (sql: string, ...p: Val[]) => { const r = (await send(q, sql, p)).rows[0]; return (r && tidy(r)) as never; },
});
const inside = (q: Raw): Db => {
  const db: Db = {
    ...via(q), tx: (f) => f(db),
    run: async (sql, ...p) => {
      const { rows, how } = await send(q, sql, p), id = rows[0]?.["id"];
      // Whoever chooses the number moves the counter, so the next row does not get it again.
      if (how.ownId) await q.unsafe(`select setval('${how.table}_id_seq', greatest((select max(id) from ${how.table}), (select last_value from ${how.table}_id_seq)))`);
      return typeof id === "bigint" || typeof id === "number" ? Number(id) : 0;
    },
  };
  return db;
};
/** Opens the database with the app's own login, and refuses when a table is missing or the login may do too much. */
export async function openStore(url: string | undefined): Promise<Store> {
  const u = place(url, "DATABASE_URL"), w = connect(u.href, 1), r = connect(u.href, 4, { default_transaction_read_only: "on" });
  const change: Store["change"] = (f) => w.begin(async (q) => { await q.unsafe(`select pg_advisory_xact_lock(${LOCK})`); return await f(q, inside(q)); }) as Promise<never>;
  const stop = async () => { await Promise.all([r.close({ timeout: 5 }), w.close({ timeout: 5 })]); };
  try {
    await fits(r);
    const steps = await missing(r, false);
    if (steps.length) throw new Trouble("The tables in the database are missing or older than the app. Set DATABASE_OWNER_URL to the login that owns the database, or run the command \"tables\" once.");
    const may = (await all<{ much: boolean }>(r, "select pg_has_role(current_user, c.relowner, 'member') or has_any_column_privilege('audit', 'update') or has_table_privilege('audit', 'delete, truncate, trigger') much from pg_class c where c.oid = 'audit'::regclass"))[0];
    if (may?.much !== false) throw new Trouble("The login in DATABASE_URL could change or empty the record of who did what. Use the app's own login there, not the owner's. docs/HOSTING.md shows both.");
  } catch (e) { await stop(); throw trouble(e, u, "DATABASE_URL"); }
  return {
    ...via(r), change, tx: (f) => change((_, db) => f(db)), run: (sql, ...p) => change((_, db) => db.run(sql, ...p)), close: stop,
    still: (f) => r.begin("isolation level repeatable read read only", async (q) => { await q.unsafe(`lock table ${schema.tables.map((t) => t.name).join(", ")} in access share mode`); return await f(q); }) as Promise<never>,
  };
}
export { demoIn, MIXED, REPLACED };
