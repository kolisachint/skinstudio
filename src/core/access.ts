import { type Db, type Id, type In, list, no, type Now, type Row } from "./kit";
import { ROLE, type Role } from "./words";

// Who may see and do what. Every read and every action passes through here, on the server.

export { ROLE, type Role };
export interface User { id: Id; name: string; role: Role }
export interface Ctx { db: Db; me: User; now: Now }

export type Right =
  | "patients" | "edit" | "diary" | "book" | "clinical" | "rx" | "session" | "money" | "leads" | "stock" | "stockIn" | "follow" | "desk" | "owner";
const RIGHTS: Record<Role, Right[]> = {
  owner: ["patients", "edit", "diary", "book", "clinical", "rx", "session", "money", "leads", "stock", "stockIn", "follow", "desk", "owner"],
  doctor: ["patients", "edit", "diary", "book", "clinical", "rx", "session", "follow"],
  tenant: ["patients", "edit", "diary", "book", "clinical", "rx", "follow"],
  reception: ["patients", "edit", "diary", "book", "money", "leads", "stock", "follow", "desk"],
  staff: ["diary", "session", "stock", "stockIn"],
};
export const rights = (role: Role): Right[] => RIGHTS[role];
export const can = (c: Ctx, r: Right): boolean => RIGHTS[c.me.role].includes(r);

/** One read or one action: who may call it, and what it does. `right: null` means any signed-in person. */
export interface Door<T> { right: Right | null; run: (c: Ctx, i: In) => T }
export const door = <T>(right: Right | null, run: (c: Ctx, i: In) => T): Door<T> => ({ right, run });
export async function open<T>(d: Door<T>, c: Ctx, i: In): Promise<T> {
  if (d.right && !can(c, d.right)) no("Your login cannot do this.", 403);
  return await d.run(c, i);
}

// ---------- settings ----------
export const DEFAULTS = {
  clinic: "The Skin Studio", address: "", phone: "", gstin: "",
  open: 600, close: 1140, closed: ["Sunday"] as string[],
  idle: 15, lateCall: 15, lateMove: 30, staffDiscount: 5, gstIncluded: true, rxDays: 90, recordYears: 3,
  sources: ["Walk-in", "BNI", "Existing client", "IT camp", "WhatsApp", "Social media", "Google", "Website", "Tenant doctor", "Other"] as string[],
  expenseKinds: ["Rent", "Salaries", "Electricity", "Supplies", "Machine service", "Marketing", "Medical waste", "Other"] as string[],
  // The owner's decisions from docs/RULES.md. Each starts as the prototype had it.
  crossFinish: false, ownerTenantNotes: false, receptionAllergies: false, homeoPacks: false, referralOffers: false,
  demo: false, shift: 0, backupPass: "",
};
export type Settings = typeof DEFAULTS;
export async function settings(db: Db): Promise<Settings> {
  const s = { ...DEFAULTS } as Record<string, unknown>;
  for (const r of await db.all<{ key: string; value: string }>("select key, value from settings")) s[r.key] = JSON.parse(r.value);
  return s as Settings;
}
export async function put(db: Db, key: keyof Settings, value: unknown): Promise<void> {
  await db.run("insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value", key, JSON.stringify(value));
}

// ---------- the record of who did what ----------
export async function log(c: Ctx, act: string, what: string, patient: Id | null = null): Promise<void> {
  await c.db.run("insert into audit (at, who, act, what, patient) values (?, ?, ?, ?, ?)", c.now.at, c.me.id, act, what, patient);
}

/** The record keeps every word. What a tenant doctor's patient said or had is cut off here for an owner who may not read it. */
export const hush = (act: string, what: string): string => (act === "cancelled" || act === "noshow" ? what.replace(/ \([^]*\)$/, "") : ["photo", "call", "coming"].includes(act) ? what.replace(/: [^]*$/, "") : act === "undo" ? what.replace(/^(Undid: [^:]*): [^]*$/, "$1") : what);

// ---------- patients ----------
export interface PRow extends Row { id: number; no: string; name: string; tenant: number | null; mobile: string; allergies: string; active: number }
/** Clinic doctors see clinic patients, a tenant doctor their own, treatment staff those of today. */
export function patientSql(c: Ctx, p = "p"): string {
  if (c.me.role === "tenant") return `${p}.tenant = ${c.me.id}`;
  if (c.me.role === "doctor") return `${p}.tenant is null`;
  if (c.me.role === "staff") return `${p}.tenant is null and exists (select 1 from appts x join services sv on sv.id = x.service where x.patient = ${p}.id and x.date = '${c.now.date}' and sv.treatment = 1)`;
  return "true";
}
export async function patient(c: Ctx, id: Id): Promise<PRow> {
  return await c.db.get<PRow>(`select p.* from patients p where p.id = ? and ${patientSql(c)}`, id) ?? no("That patient was not found.", 404);
}
/** May this person read the medical record of this patient? Reception never may. */
export async function reads(c: Ctx, p: { tenant: number | null }): Promise<boolean> {
  if (!can(c, "clinical")) return false;
  if (c.me.role === "tenant") return p.tenant === c.me.id;
  return p.tenant === null || (c.me.role === "owner" && (await settings(c.db)).ownerTenantNotes);
}
/** May this person write in it? */
export const writes = (c: Ctx, p: { tenant: number | null }): boolean => can(c, "clinical") && (c.me.role === "tenant" ? p.tenant === c.me.id : p.tenant === null);
export async function record(c: Ctx, id: Id): Promise<PRow> {
  const p = await patient(c, id);
  return writes(c, p) ? p : no("That patient was not found.", 404);
}
export const seesAllergies = async (c: Ctx, p: { tenant: number | null }): Promise<boolean> =>
  await reads(c, p) || c.me.role === "staff" || (c.me.role === "reception" && (await settings(c.db)).receptionAllergies);

// ---------- visits ----------
export interface ARow extends Row {
  id: number; patient: number; doctor: number; room: number; machine: number | null; service: number; date: string; start: number; mins: number;
  status: string; pack: number | null; invoice: string | null; note: string; by: number | null; walkin: number; began: number | null;
  why: string; coming: string; wants: string; away: string | null;
}
const isTenant = (a: string) => `${a}.doctor in (select id from users where role = 'tenant')`;
export function visitSql(c: Ctx, a = "a"): string {
  if (c.me.role === "tenant") return `${a}.doctor = ${c.me.id}`;
  if (c.me.role === "doctor") return `not (${isTenant(a)})`;
  if (c.me.role === "staff") return `not (${isTenant(a)}) and ${a}.date = '${c.now.date}' and ${a}.service in (select id from services where treatment = 1)`;
  return "true";
}
export async function visit(c: Ctx, id: Id): Promise<ARow> {
  return await c.db.get<ARow>(`select a.* from appts a where a.id = ? and ${visitSql(c)}`, id) ?? no("That visit was not found.", 404);
}
export const tenantDoctor = async (db: Db, id: Id): Promise<boolean> => await db.get("select 1 from users where id = ? and role = 'tenant'", id) !== undefined;
/** Start, finish and consent: the visit's own doctor, the owner for a clinic doctor, or another clinic doctor when the owner allows it. */
export async function treats(c: Ctx, a: { doctor: number }): Promise<boolean> {
  if (a.doctor === c.me.id) return true;
  if (await tenantDoctor(c.db, a.doctor)) return false;
  return c.me.role === "owner" || (c.me.role === "doctor" && (await settings(c.db)).crossFinish);
}

// ---------- undo, for everyday steps only ----------
const TABLES = ["appts", "follows", "leads"] as const;
type Table = (typeof TABLES)[number];
const snap = async (db: Db, t: Table | Side["t"], id: Id): Promise<string | null> => { const r = await db.get(`select * from ${t} where id = ?`, id); return r ? JSON.stringify(r) : null; };
// A step can also add or take away a call, a plan or a request of the same patient. These go back together with it.
const SIDES = ["follows", "nexts", "asks", "appts"] as const;
interface Side { t: (typeof SIDES)[number]; id: Id; before: string | null; after: string | null }
async function sides(db: Db, p: Id | null): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (p !== null) for (const t of SIDES) for (const r of await db.all(`select * from ${t} where patient = ? order by id`, p)) m.set(`${t} ${r["id"]}`, JSON.stringify(r));
  return m;
}
/** Runs a change to one row and keeps what is needed to take it back for ten minutes. A new row names its patient. */
export async function undoable(c: Ctx, t: Table, id: Id | null, say: string, change: () => Promise<Id | void>, of: Id | null = null): Promise<{ say: string; undo: Id; id: Id }> {
  const before = id === null ? null : await snap(c.db, t, id), p = of ?? (before ? ((JSON.parse(before) as Row)["patient"] as Id | null) : null), was = await sides(c.db, p);
  const row = await change() ?? id ?? no("Nothing changed."), is = await sides(c.db, p);
  const more = [...new Set([...was.keys(), ...is.keys()])].filter((k) => k !== `${t} ${row}` && was.get(k) !== is.get(k)).map((k): Side => ({ t: k.split(" ")[0] as Side["t"], id: Number(k.split(" ")[1]), before: was.get(k) ?? null, after: is.get(k) ?? null }));
  const undo = await c.db.run("insert into undos (user, tbl, row, before, after, say, at, more) values (?, ?, ?, ?, ?, ?, ?, ?)", c.me.id, t, row, before, await snap(c.db, t, row) ?? "", say, c.now.ms, JSON.stringify(more));
  return { say, undo, id: row };
}
export async function takeBack(c: Ctx, id: Id): Promise<{ say: string }> {
  const u = await c.db.get<{ tbl: Table; row: number; before: string | null; after: string; say: string; at: number; more: string }>("select * from undos where id = ? and user = ?", id, c.me.id) ?? no("There is nothing to undo.");
  if (c.now.ms - u.at > 600_000 || !TABLES.includes(u.tbl)) no("It is too late to undo this.");
  const more = list<Side>(u.more);
  for (const s of [{ t: u.tbl, id: u.row, after: u.after }, ...more]) if (await snap(c.db, s.t, s.id) !== s.after) no("Someone has changed this since. It was not undone.");
  // The row itself comes last, because the others point to it.
  for (const s of [...more, { t: u.tbl, id: u.row, before: u.before, after: u.after }]) {
    if (s.before === null) { if (s.t === "appts") await c.db.run("update asks set appt = null where appt = ?", s.id); await c.db.run(`delete from ${s.t} where id = ?`, s.id); continue; }
    const old = JSON.parse(s.before) as Row, keys = Object.keys(old).filter((k) => s.after === null || k !== "id"), v = keys.map((k) => old[k] ?? null);
    if (s.after === null) await c.db.run(`insert into ${s.t} (${keys.join(", ")}) values (${keys.map(() => "?").join(",")})`, ...v);
    else await c.db.run(`update ${s.t} set ${keys.map((k) => `${k} = ?`).join(", ")} where id = ?`, ...v, s.id);
  }
  await c.db.run("delete from undos where id = ?", id);
  // An undone step still belongs to its patient in the record.
  const last = JSON.parse(u.after || u.before || "{}") as Row, who = last["patient"];
  await log(c, "undo", `Undid: ${u.say}`, typeof who === "number" ? who : null);
  return { say: "Undone" };
}

export interface DRow { id: number; short: string; name: string; qual: string; reg: string; system: string; does: number[]; off: string[]; start: number; stop: number; tone: string; tenant: boolean }
export async function doctors(db: Db): Promise<DRow[]> {
  return (await db.all("select d.*, u.name, u.role from doctors d join users u on u.id = d.id where u.active = 1 order by d.id")).map((r) => ({
    id: r["id"] as number, short: r["short"] as string, name: r["name"] as string, qual: r["qual"] as string, reg: r["reg"] as string, system: r["system"] as string,
    does: list<number>(r["does"]), off: list<string>(r["off"]), start: r["start"] as number, stop: r["stop"] as number, tone: r["tone"] as string, tenant: r["role"] === "tenant",
  }));
}
/** The doctors this person has in the diary. */
export const doctorsFor = async (c: Ctx): Promise<DRow[]> => (await doctors(c.db)).filter((d) => (c.me.role === "tenant" ? d.id === c.me.id : c.me.role === "doctor" || c.me.role === "staff" ? !d.tenant : true));
export const doctorName = async (db: Db, id: Id): Promise<string> => (await db.get<{ short: string }>("select short from doctors where id = ?", id))?.short ?? "the doctor";
/** The line a prescription must carry. */
export async function signature(db: Db, id: Id): Promise<string> {
  const d = await db.get<{ name: string; qual: string; reg: string }>("select u.name, d.qual, d.reg from doctors d join users u on u.id = d.id where d.id = ?", id);
  return d ? [d.name, d.qual, d.reg && `Reg. no. ${d.reg}`].filter(Boolean).join(", ") : "";
}
