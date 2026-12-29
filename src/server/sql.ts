// The app's SQL is written once, in the plain SQL that SQLite and PostgreSQL share. This file turns the few differences into PostgreSQL's words.
// It is strict: what it does not know, it refuses with a hint. docs/DATABASE.md lists the rules for writing queries.

interface Tok { k: "word" | "name" | "str" | "num" | "?" | "op"; s: string; /** Stands right after the token before it. */ glued: boolean }
/** SQL that would not mean the same in both databases. */
export class BadSql extends Error {}
const LEX = /(\s+|--[^\n]*)|('(?:[^']|'')*')|("(?:[^"]|"")+")|([A-Za-z_][A-Za-z0-9_]*)|(\d+)|(\?)|(\|\||<>|<=|>=|!=|==|[-+*/%=<>(),.;])/y;
function lex(sql: string): Tok[] {
  const out: Tok[] = [];
  let glued = false;
  for (LEX.lastIndex = 0; LEX.lastIndex < sql.length;) {
    const at = LEX.lastIndex, m = LEX.exec(sql);
    if (!m) throw new BadSql(`The sign ${sql[at]} is not used here. Values go in as ?. ${sql.slice(Math.max(0, at - 30), at + 30)}`);
    if (m[1] !== undefined) { glued = false; continue; }
    const k = m[2] !== undefined ? "str" : m[3] !== undefined ? "name" : m[4] !== undefined ? "word" : m[5] !== undefined ? "num" : m[6] !== undefined ? "?" : "op", last = out.at(-1);
    if (glued && last && ((k === "str" && last.k === "word") || (last.k === "num" && (k === "word" || m[0] === ".")))) throw new BadSql(`Write plain words and whole numbers, not ${last.s}${m[0]}`);
    if (glued && last?.s === "-" && m[0].startsWith(">")) throw new BadSql("Lists are kept as text. Open them in the app with list().");
    out.push({ k, s: m[0], glued });
    glued = true;
  }
  return out;
}
const low = (t: Tok | undefined): string => (t?.k === "word" ? t.s.toLowerCase() : t?.k === "op" ? t.s : "");
function close(t: Tok[], open: number): number {
  let depth = 0;
  for (let i = open; i < t.length; i++) { if (t[i]?.s === "(" && t[i]?.k === "op") depth++; else if (t[i]?.s === ")" && t[i]?.k === "op" && --depth === 0) return i; }
  throw new BadSql("A bracket is not closed.");
}
/** Splits at the commas that stand outside brackets. */
function split(t: Tok[], at = ","): Tok[][] {
  const out: Tok[][] = [[]];
  let depth = 0;
  for (const x of t) { if (x.k === "op") { if (x.s === "(") depth++; if (x.s === ")") depth--; if (x.s === at && depth === 0) { out.push([]); continue; } } out.at(-1)?.push(x); }
  return out;
}
const glue = (p: string[]): string => p.join(" ").replaceAll(" . ", ".");

// ---------- names ----------
const set = (s: string) => new Set(s.split(" "));
/** Names that PostgreSQL keeps for itself. In quotes they work. Without them, "user" would even mean the person at the database. */
const KEPT = set("user full analyse analyze array asymmetric symmetric authorization binary both concurrently fetch freeze grant lateral leading trailing localtime localtimestamp only overlaps placing similar some tablesample variadic verbose window current_user current_role session_user system_user");
/** Names that mean something in a query, so they can never name a column. */
const NEVER = set("all and any as asc between case cast check collate column constraint create cross default desc distinct do else end except exists false for foreign from group having ilike in inner insert intersect into is isnull join left like limit natural not notnull null offset on or order outer primary references returning right select set table then to true union unique update using values when where with");
const name = (s: string): string => (KEPT.has(s.toLowerCase()) || (/[a-z]/.test(s) && /[A-Z]/.test(s)) ? `"${s}"` : s);

// ---------- queries ----------
const BEFORE_BRACKET = set("in and or not values exists as on from where select when then else case join by like between union all except intersect having set distinct conflict is limit offset over filter check with");
const SAME = set("count min max coalesce nullif lower upper length replace substr trim abs string_agg");
const HINT: Record<string, string> = {
  group_concat: "Use string_agg(x, ', ').", iif: "Use case when ... then ... else ... end.", total: "Use coalesce(sum(x), 0).", avg: "Add up in SQL and divide in the app.", round: "Round in the app.", last_insert_rowid: "run() returns the new row's id.",
  date: "Dates are text and come from the app's clock, c.now.", datetime: "Times come from the app's clock, c.now.", strftime: "Dates are text, so use substr(x, 1, 7).", julianday: "Use daysFrom in the app.", unixepoch: "Times come from the app's clock, c.now.",
};
const BAD: Record<string, string> = {
  rowid: "Use the column id.", _rowid_: "Use the column id.", glob: "Use like.", regexp: "Use like.", match: "Use like.", collate: "Compare lower(x) instead.", pragma: "The app does not tune the database.", autoincrement: "Leave it out.",
};
export interface Said { text: string; /** Which values are sent, in order. An empty value is written as null. */ use: number[]; /** An insert that names its id. */ table: string; ownId: boolean }
export interface Facts { /** Columns that are never empty in any table. */ solid: Set<string>; /** Tables that number their rows. */ counted: Set<string> }
/** `kinds` has one letter for each value: t for text, n for a whole number, 0 for null. */
export function translate(sql: string, kinds: string, facts: Facts): Said {
  const t = lex(sql), use: number[] = [], out: string[] = [];
  if (low(t.at(-1)) === ";") t.pop();
  if (t.some((x) => low(x) === ";")) throw new BadSql("One statement at a time.");
  const start = low(t[0]);
  if (!["select", "with", "insert", "update", "delete"].includes(start)) throw new BadSql(`The app does not run "${start}" here.`);
  let seen = 0;
  const hole = (): string => {
    const k = kinds[seen++];
    if (k === undefined) throw new BadSql("There are more ? than values.");
    if (k === "0") return "null";
    use.push(seen - 1);
    return `$${use.length}::${k === "n" ? "bigint" : "text"}`;
  };
  // Tables behind a left join can be empty in a row, whatever their columns say.
  const loose = new Set(t.flatMap((x, i) => { if (low(x) !== "left") return []; const k = low(t[i + 1]) === "outer" ? i + 3 : i + 2; return [low(t[k]), low(t[k + 1]) === "as" ? low(t[k + 2]) : low(t[k + 1])]; })), renamed = new Set(t.filter((_, i) => low(t[i - 1]) === "as").map(low));
  /** SQLite puts empty values first, PostgreSQL last. */
  const ordered = (i: Tok[]): string[] => {
    const words = i.map(low);
    if (words.includes("nulls")) return walk(i);
    const down = words.at(-1) === "desc", bare = words.at(-1) === "asc" || down ? i.slice(0, -1) : i, col = low(bare.at(-1));
    const sure = facts.solid.has(col) && !renamed.has(col) && (bare.length === 1 ? !loose.size : bare.length === 3 && bare[1]?.s === "." && !loose.has(low(bare[0])));
    return [...walk(i), ...(sure ? [] : [down ? "nulls last" : "nulls first"])];
  };
  function walk(x: Tok[]): string[] {
    const o: string[] = [];
    for (let i = 0; i < x.length; i++) {
      const a = x[i], b = x[i + 1];
      if (!a) break;
      const w = low(a), n = low(b);
      if (a.k === "?") { o.push(hole()); continue; }
      if (a.k === "op") { o.push(a.s === "==" ? "=" : a.s); continue; }
      if (a.k !== "word") { o.push(a.s); continue; }
      const field = low(x[i - 1]) === ".";
      if (field) { o.push(name(a.s)); continue; }
      if (n === "." ) { o.push(name(a.s)); continue; }
      if (BAD[w]) throw new BadSql(`PostgreSQL does not know ${w}. ${BAD[w]}`);
      if (w === "or" && low(x[i - 1]) === "insert") {
        if (n !== "ignore") throw new BadSql(`Use "insert ... on conflict (...) do update set ..." instead of "insert or ${n}".`);
        i++; ignore = true; continue;
      }
      if (w === "is") {
        const y = n === "not" ? low(x[i + 2]) : n;
        if (y !== "null" && y !== "distinct") throw new BadSql('Use "is not distinct from ?" to compare with a value that can be empty.');
        o.push("is"); continue;
      }
      if (w === "order" && n === "by") {
        let e = i + 2;
        for (let d = 0; e < x.length; e++) { const s = low(x[e]); if (s === "(") d++; if (s === ")" && d-- === 0) break; if (d === 0 && ["limit", "offset", "union", "except", "intersect"].includes(s)) break; }
        o.push("order by", split(x.slice(i + 2, e)).map((p) => glue(ordered(p))).join(", "));
        i = e - 1; continue;
      }
      if (w === "limit") {
        if (n === "-") throw new BadSql("Leave limit out instead of writing a negative one.");
        if (low(x[i + 2]) === ",") throw new BadSql('Use "limit ? offset ?".');
        o.push("limit"); continue;
      }
      // "like" makes no difference between a and A in SQLite, and a backslash is only a backslash there.
      if (w === "like") {
        let e = i + 1;
        for (;;) {
          const p = x[e];
          if (!p || (p.k === "op" && p.s !== "(")) throw new BadSql("Put a ? or a text after like.");
          if (p.s === "(" && p.k === "op") e = close(x, e) + 1;
          else if (p.k === "word" && low(x[e + 1]) === "(") e = close(x, e + 1) + 1;
          else if (low(x[e + 1]) === ".") e += 3;
          else e++;
          if (low(x[e]) !== "||") break;
          e++;
        }
        o.push("ilike", ...walk(x.slice(i + 1, e)), ...(low(x[e]) === "escape" ? [] : ["escape ''"]));
        i = e - 1; continue;
      }
      if (n === "(" && !BEFORE_BRACKET.has(w) && low(x[i - 1]) !== "into") {
        const e = close(x, i + 1), inside = x.slice(i + 2, e), args = split(inside);
        if (HINT[w]) throw new BadSql(`${w}() is not in both databases. ${HINT[w]}`);
        if (w === "sum") {
          if (["over", "filter"].includes(low(x[e + 1]))) throw new BadSql("Use sum(case when ... then x else 0 end), without over or filter.");
          o.push("cast ( sum (", ...walk(inside), ") as bigint )"); i = e; continue;
        }
        if (w === "ifnull") { o.push("coalesce (", ...walk(inside), ")"); i = e; continue; }
        if (w === "instr") { o.push("strpos (", ...walk(inside), ")"); i = e; continue; }
        if (w === "cast") {
          if (low(inside.at(-1)) !== "text") throw new BadSql("Only cast(x as text) means the same in both databases.");
          o.push("cast (", ...walk(inside), ")"); i = e; continue;
        }
        if (!SAME.has(w)) throw new BadSql(`${w}() is not on the list of functions that both databases know. Do it in the app, or add it to src/server/sql.ts with a test.`);
        if ((w === "min" || w === "max") && args.length > 1) throw new BadSql(`${w}() takes one value. Use case when ... to pick from several.`);
        if (w === "trim" && args.length > 1) throw new BadSql("trim() takes one value.");
        if (w === "substr" && low(args[1]?.[0]) === "-") throw new BadSql("substr() counts from the start only.");
        o.push(w); continue;
      }
      o.push(w === "full" && (n === "join" || n === "outer") ? a.s : name(a.s));
    }
    return o;
  }
  let ignore = false, table = "", ownId = false;
  out.push(...walk(t));
  if (seen !== kinds.length) throw new BadSql(`There are ${kinds.length} values for ${seen} places.`);
  if (start === "insert") {
    const at = t.findIndex((x) => low(x) === "into");
    table = low(t[at + 1]);
    if (low(t[at + 2]) !== "(") throw new BadSql(`Name the columns: insert into ${table} (...).`);
    ownId = facts.counted.has(table) && t.slice(at + 3, close(t, at + 2)).some((x) => low(x) === "id");
    if (ignore) out.push("on conflict do nothing");
    if (facts.counted.has(table) && !t.some((x) => low(x) === "returning")) out.push("returning id");
  }
  return { text: glue(out), use, table, ownId };
}

// ---------- tables ----------
export interface Column { name: string; make: string; identity: boolean; /** Can be added to a table that has rows. */ easy: boolean; full: boolean }
export interface Table { name: string; cols: Column[]; key: string }
/** Something that belongs to a table and can be made again at any time. */
export interface Part { kind: "constraint" | "index" | "trigger"; on: string; name: string; make: string; last: boolean }
export interface Schema { tables: Table[]; parts: Part[]; facts: Facts }
/** Reads src/core/schema.sql. It knows only what that file uses, and says so when it meets something new. */
export function readSchema(sql: string): Schema {
  const tables: Table[] = [], parts: Part[] = [], filled = new Map<string, boolean>(), counted = new Set<string>();
  const none: Facts = { solid: new Set(), counted: new Set() };
  const expr = (t: Tok[]): string => translate(`select ${t.map((x) => x.s).join(" ")}`, "", none).text.slice(7);
  const own = (s: string, of: string): string => { if (NEVER.has(s.toLowerCase()) || s !== s.toLowerCase()) throw new BadSql(`${of} cannot be called "${s}". That word means something in a query, or has capitals.`); return name(s); };
  const all = lex(sql);
  for (let i = 0; i < all.length;) {
    let e = i;
    // A trigger holds a ; of its own and stops at "end;".
    const trigger = low(all[i + 1]) === "trigger";
    for (let d = 0; e < all.length; e++) { const s = low(all[e]); if (s === "(") d++; if (s === ")") d--; if (s === ";" && d === 0 && (!trigger || low(all[e - 1]) === "end")) break; }
    const t = all.slice(i, e), said = () => t.slice(0, 12).map((x) => x.s).join(" ");
    i = e + 1;
    if (!t.length) continue;
    const words = t.map(low), unique = words[1] === "unique", kind = words[unique ? 2 : 1], from = (unique ? 3 : 2) + 3, called = t[from]?.s ?? "";
    if (words[0] !== "create" || words.slice(from - 3, from).join(" ") !== "if not exists") throw new BadSql(`Start with "create table if not exists", or index, or trigger: ${said()}`);
    if (kind === "index") {
      const b = from + 3, end = close(t, b), where = words[end + 1] === "where" ? ` where ${expr(t.slice(end + 2))}` : "";
      if (words[from + 1] !== "on" || (end + 1 < t.length && !where)) throw new BadSql(`This index is not clear: ${said()}`);
      parts.push({ kind, on: words[from + 2] ?? "", name: called, last: true, make: `create ${unique ? "unique " : ""}index ${called} on ${name(t[from + 2]?.s ?? "")} (${split(t.slice(b + 1, end)).map((x) => { const d = low(x.at(-1)) === "desc"; return `${expr(d ? x.slice(0, -1) : x)}${d ? " desc" : ""}`; }).join(", ")})${where}` });
    } else if (kind === "trigger") {
      const what = words[from + 2], of = words[from + 3] === "of", on = words.indexOf("on", from), msg = t[on + 6]?.s ?? "";
      if (words[from + 1] !== "before" || !["delete", "update"].includes(what ?? "") || words.slice(on + 2, on + 6).join(" ") !== "begin select raise (" || low(t[on + 7]) !== "," || t[on + 8]?.k !== "str" || words.slice(on + 9).join(" ") !== ") ; end" || msg.toLowerCase() !== "abort") throw new BadSql(`A trigger can only refuse: create trigger if not exists NAME before delete on TABLE begin select raise(abort, 'Why'); end. ${said()}`);
      const cols = of ? ` of ${split(t.slice(from + 4, on)).map((x) => name(x[0]?.s ?? "")).join(", ")}` : "", table = words[on + 1] ?? "", say = t[on + 8]?.s;
      parts.push({ kind, on: table, name: called, last: true, make: `create trigger ${called} before ${what}${cols} on ${name(table)} for each row execute function refuse(${say})` });
      // PostgreSQL can also empty a whole table at once, so what must not be deleted must not be emptied.
      if (what === "delete") parts.push({ kind, on: table, name: `${called}_all`, last: true, make: `create trigger ${called}_all before truncate on ${name(table)} for each statement execute function refuse(${say})` });
    } else if (kind === "table") {
      const b = from + 1, end = close(t, b), tail = words.slice(end + 1).join(" "), table: Table = { name: own(called, "A table"), cols: [], key: "" };
      if (tail !== "strict") throw new BadSql(`End the table ${called} with ") strict;".`);
      const part = (n: string, make: string, last = false) => { const id = `${called}_${n}`; parts.push({ kind: "constraint", on: called, name: id, last, make: `alter table ${table.name} add constraint ${id} ${make}` }); };
      const refers = (c: string, q: Tok[]): number => { const col = low(q[1]) === "(" ? q[2]?.s : undefined; part(`${c}_ref`, `foreign key (${name(c)}) references ${name(q[0]?.s ?? "")}${col ? ` (${name(col)})` : ""} deferrable`, true); return col ? 4 : 1; };
      for (const [n, x] of split(t.slice(b + 1, end)).entries()) {
        const first = low(x[0]);
        if (["primary", "unique", "check", "foreign", "constraint"].includes(first) && ["key", "("].includes(low(x[1]))) {
          const e2 = close(x, first === "primary" || first === "foreign" ? 2 : 1), cols = () => split(x.slice(first === "primary" ? 3 : 2, e2)).map((y) => name(y[0]?.s ?? "")).join(", ");
          if (first === "foreign" || first === "constraint" || e2 !== x.length - 1) throw new BadSql(`Write this next to the column of ${called}: ${x.map((y) => y.s).join(" ")}`);
          if (first === "primary") table.key = `primary key (${cols()})`; else part(`${first}${n}`, first === "unique" ? `unique (${cols()})` : `check (${expr(x.slice(2, e2))})`);
          continue;
        }
        const c = x[0]?.s ?? "", col = own(c, `A column of ${called}`), type = low(x[1]);
        if (type !== "integer" && type !== "text") throw new BadSql(`${called}.${c} must be integer or text. Money is whole paise, dates are text.`);
        let must = false, def = "", key = false, refs = false;
        for (let k = 2; k < x.length;) {
          const w = low(x[k]), v = low(x[k + 1]);
          if (w === "primary" && v === "key") { key = true; k += 2; }
          else if (w === "not" && v === "null") { must = true; k += 2; }
          else if (w === "unique") { part(`${c}_unique`, `unique (${col})`); k++; }
          else if (w === "default") { const neg = v === "-" ? 1 : 0, y = x[k + 1 + neg]; if (y?.k !== "num" && y?.k !== "str") throw new BadSql(`The default of ${called}.${c} must be a number or a text.`); def = ` default ${neg ? "-" : ""}${y.s}`; k += 2 + neg; }
          else if (w === "check" && v === "(") { const z = close(x, k + 1); part(`${c}_check`, `check (${expr(x.slice(k + 2, z))})`); k = z + 1; }
          else if (w === "references") { refs = true; k += 1 + refers(c, x.slice(k + 1)); }
          else throw new BadSql(`This is new in ${called}.${c}: ${x.slice(k).map((y) => y.s).join(" ")}. Add it to src/server/sql.ts.`);
        }
        const identity = key && type === "integer" && !refs;
        // The text sorts by its letters' codes, as in SQLite, whatever language the server speaks.
        table.cols.push({ name: c, identity, easy: !key && (!must || def !== ""), full: must || key, make: `${type === "integer" ? "bigint" : 'text collate "C"'}${identity ? " generated by default as identity" : ""}${def}${must ? " not null" : ""}${key ? " primary key" : ""}` });
        filled.set(c, (filled.get(c) ?? true) && (must || key));
        if (identity) { if (c !== "id") throw new BadSql(`Call the number of ${called} "id".`); counted.add(called); }
      }
      tables.push(table);
    } else throw new BadSql(`Only tables, indexes and triggers: ${said()}`);
  }
  for (const p of parts) if (!tables.some((t) => t.name === name(p.on))) throw new BadSql(`${p.name} belongs to ${p.on}, which is not a table here.`);
  return { tables, parts, facts: { solid: new Set([...filled].filter((x) => x[1]).map((x) => x[0])), counted } };
}
