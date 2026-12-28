import type { Appt, Clinic, Doctor, Id, Invoice, Item, Mode, Pack, Patient, Role, Room, Rx, Service, User } from "./types";
import { DOCTORS, MACHINES, overlap, ROOMS, SERVICES, svc, TENANT, USERS } from "./seed";
import { addDays, clock, daysFrom, inr, NOW, plural, TODAY, weekday, when } from "./format";

// The clinic's rules, with no screen code. All three prototypes share this file,
// so they differ only in design. Every action returns a new state or a plain-language refusal.

// Every rule takes the person who acts, and checks what that person may do. The full build runs these on the server.

/** `undo` marks the few everyday steps that may be taken back. */
export type Result = { ok: true; s: Clinic; say: string; undo: boolean } | { ok: false; say: string };
const no = (say: string): Result => ({ ok: false, say });
const yes = (s: Clinic, say: string, undo = false): Result => ({ ok: true, s, say, undo });

export type Right = "clinical" | "money" | "stock" | "adjust" | "cancelInvoice" | "revenue" | "log";
const RIGHTS: Record<Role, Right[]> = {
  owner: ["clinical", "money", "stock", "adjust", "cancelInvoice", "revenue", "log"],
  doctor: ["clinical"],
  tenant: ["clinical"],
  reception: ["money", "stock"],
};
export const can = (role: Role, right: Right): boolean => RIGHTS[role].includes(right);
export const user = (id: Id): User => USERS.find((u) => u.id === id) ?? { id, name: id, role: "reception", job: "" };

// ---------- who may see and do what ----------
/** A tenant's patients come only through the tenant doctor. */
export const tenantPatient = (p: Patient): boolean => p.source === "Tenant doctor";
/** May this person open this visit at all? */
export const sees = (me: User, a: Appt): boolean =>
  me.role === "tenant" ? a.doctor === me.id : me.role === "doctor" ? a.doctor !== TENANT : true;
/** Start, finish and consent: the visit's own doctor, or the owner for a clinic doctor. */
export const treats = (me: User, a: Appt): boolean => a.doctor === me.id || (me.role === "owner" && a.doctor !== TENANT);
const knows = (me: User, p: Patient): boolean => (me.role === "tenant" ? tenantPatient(p) : me.role === "doctor" ? !tenantPatient(p) : true);
/** May this person write in this patient's medical record? */
export const writes = (me: User, p: Patient): boolean => can(me.role, "clinical") && (me.role === "tenant") === tenantPatient(p);
export const doctorsFor = (me: User): Doctor[] => DOCTORS.filter((x) => (me.role === "tenant" ? x.id === me.id : me.role === "doctor" ? x.id !== TENANT : true));
export const roomsFor = (me: User): Room[] => ROOMS.filter((x) => (me.role === "tenant" ? x.id === "r4" : me.role === "doctor" ? x.id !== "r4" : true));

/**
 * What one person receives. Screens get only this, never the full records, so a hidden field is absent and not just unseen.
 * The full build does this on the server.
 */
export function viewFor(s: Clinic, me: User): Clinic {
  const clinical = can(me.role, "clinical"), money = can(me.role, "money"), adjust = can(me.role, "adjust");
  const mine = new Set(s.patients.filter((p) => knows(me, p)).map((p) => p.id));
  const record = (p: Patient) => clinical && writes(me, p);
  const open = new Set(s.patients.filter(record).map((p) => p.id));
  const strip = ({ note: _note, by: _by, ...a }: Appt): Appt => a;
  return {
    patients: s.patients.filter((p) => mine.has(p.id)).map((p) => (open.has(p.id) ? p : { ...p, allergies: [], concern: "", consents: [] })),
    appts: s.appts.filter((a) => sees(me, a)).map((a) => (open.has(a.patient) ? a : strip(a))),
    blocks: s.blocks.filter((b) => me.role !== "tenant" || b.doctor === me.id),
    packs: me.role === "tenant" ? [] : s.packs,
    invoices: money ? s.invoices : [],
    items: s.items.filter((i) => adjust || i.dose).map((i) => (can(me.role, "stock") ? i : { ...i, batches: [], paise: 0 })),
    rx: s.rx.filter((x) => open.has(x.patient)),
    follows: s.follows.filter((f) => mine.has(f.patient)),
    log: can(me.role, "log") ? s.log : [],
    stock: adjust ? s.stock : [],
    nextInvoice: 0,
  };
}

// ---------- looking things up ----------
/** Stands for someone this person may not see, for the moment when another person signs in over an open panel. */
const HIDDEN: Patient = { id: "", no: "", name: "Not shown", age: 0, gender: "X", mobile: "", allergies: [], concern: "", source: "", since: "", consents: [], offers: false };
export function patient(s: Clinic, id: Id): Patient {
  return s.patients.find((x) => x.id === id) ?? HIDDEN;
}
export const doctorName = (id: Id): string => DOCTORS.find((x) => x.id === id)?.short ?? id;
export const roomName = (id: Id): string => ROOMS.find((x) => x.id === id)?.name ?? id;
export const machineName = (id: Id): string => MACHINES.find((x) => x.id === id)?.name ?? id;
export const appt = (s: Clinic, id: Id): Appt | undefined => s.appts.find((a) => a.id === id);
export const total = (i: Invoice): number => i.lines.reduce((t, l) => t + l.paise * l.qty, 0);
export const paid = (i: Invoice): number => i.payments.reduce((t, p) => t + p.paise, 0);
export const due = (i: Invoice): number => (i.cancelled ? 0 : total(i) - paid(i));
export const dueOf = (s: Clinic, pid: Id): number => s.invoices.filter((i) => i.patient === pid).reduce((t, i) => t + due(i), 0);
export const left = (p: Pack): number => p.total - p.used.length;
/** Sessions that are not used and not already promised to another booked visit. */
export const spare = (s: Clinic, k: Pack, ignore?: Id): number =>
  left(k) - s.appts.filter((a) => a.id !== ignore && a.pack === k.id && (a.status === "booked" || a.status === "arrived" || a.status === "inroom")).length;
export const packsOf = (s: Clinic, pid: Id): Pack[] => s.packs.filter((k) => k.patient === pid);
export const day = (s: Clinic, date: string): Appt[] => s.appts.filter((a) => a.date === date).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
export const openBills = (s: Clinic): Invoice[] => s.invoices.filter((i) => due(i) > 0).sort((a, b) => (a.date === b.date ? due(b) - due(a) : b.date.localeCompare(a.date)));
export const age = (i: Invoice): number => daysFrom(i.date, TODAY);

export function search(s: Clinic, q: string): Patient[] {
  const t = q.trim().toLowerCase();
  if (!t) return s.patients;
  const digits = t.replace(/\D/g, "");
  const hits = s.patients.filter((p) => p.name.toLowerCase().includes(t) || p.no.toLowerCase().includes(t) || (digits.length > 1 && p.mobile.replace(/\D/g, "").includes(digits)));
  // "neha" must find Neha before Sneha: names that start with the words typed come first.
  const starts = (p: Patient) => ` ${p.name.toLowerCase()}`.includes(` ${t}`);
  return hits.sort((a, b) => Number(starts(b)) - Number(starts(a)));
}

export const STATUS: Record<Appt["status"], string> = {
  booked: "Booked", arrived: "Waiting", inroom: "In room", done: "Done", noshow: "No-show", cancelled: "Cancelled",
};
export const consented = (s: Clinic, a: Appt): boolean => svc(a.service).uses.length === 0 || patient(s, a.patient).consents.includes(a.service);
/** One button per visit: the only sensible next step for this person. "ask" steps open a short form first. */
export type Next = { word: string; ask: "consent" | "finish" | null };
export function nextStep(s: Clinic, a: Appt, me: User): Next | null {
  if (a.date !== TODAY || !sees(me, a)) return null;
  if (a.status === "booked") return { word: "Check in", ask: null };
  if (!treats(me, a)) return null;
  if (a.status === "arrived") return consented(s, a) ? { word: "Start", ask: null } : { word: "Get consent", ask: "consent" };
  if (a.status === "inroom") return { word: "Finish", ask: "finish" };
  return null;
}
/** A person is a no-show only after the visit was due to start. */
export const late = (a: Appt): boolean => a.date === TODAY && a.start <= NOW;

/** Who needs this person's attention first. Doctors see their room; reception sees the desk. */
export type Turn = { kind: "visit"; appt: Appt } | { kind: "bill"; invoice: Invoice };
export function turns(s: Clinic, me: User): Turn[] {
  const role = me.role;
  const t = day(s, TODAY).filter((a) => sees(me, a));
  const visits = t.filter((a) => a.status === "booked" || a.status === "arrived" || a.status === "inroom");
  const rank = (a: Appt): number => {
    if (role === "reception") return a.status === "booked" ? 0 : 2;
    // A doctor's own patients come first. Other people's visits follow.
    const mine = a.doctor === me.id ? 0 : role === "owner" && a.doctor !== TENANT ? 0 : 10;
    const over = a.status === "inroom" && a.start + a.mins <= NOW;
    // Someone whose room or doctor is still busy cannot be next, however long they have waited.
    if (a.status === "arrived") return mine + (busy(s, a) ? 3 : 1);
    return mine + (over ? 0 : a.status === "inroom" ? 2 : 4);
  };
  const list: Turn[] = visits.sort((a, b) => rank(a) - rank(b) || a.start - b.start).map((a) => ({ kind: "visit", appt: a }));
  if (!can(role, "money")) return list;
  const bills: Turn[] = s.invoices.filter((i) => i.date === TODAY && due(i) > 0).map((i) => ({ kind: "bill", invoice: i }));
  return role === "reception" ? [...bills, ...list] : [...list, ...bills];
}

// ---------- today at a glance ----------
export function glance(s: Clinic) {
  const t = day(s, TODAY);
  const billed = s.invoices.filter((i) => i.date === TODAY && !i.cancelled).reduce((x, i) => x + total(i), 0);
  const modes: Record<Mode, number> = { UPI: 0, Cash: 0, Card: 0, "Bank transfer": 0 };
  for (const i of s.invoices) for (const p of i.payments) if (p.date === TODAY) modes[p.mode] += p.paise;
  const collected = Object.values(modes).reduce((a, b) => a + b, 0);
  return {
    billed, collected, modes,
    dues: s.invoices.reduce((x, i) => x + due(i), 0),
    seen: t.filter((a) => a.status === "done").length,
    expected: t.filter((a) => a.status !== "cancelled").length,
    waiting: t.filter((a) => a.status === "arrived").length,
    noshow: t.filter((a) => a.status === "noshow").length,
  };
}

// ---------- stock ----------
export const expired = (expiry: string): boolean => expiry < TODAY;
export const usable = (i: Item): number => i.batches.reduce((t, b) => (expired(b.expiry) ? t : t + b.qty), 0);
export const byExpiry = (i: Item) => [...i.batches].sort((a, b) => a.expiry.localeCompare(b.expiry));
/** The batch the next sale takes: earliest expiry that is still valid. */
export const nextBatch = (i: Item) => byExpiry(i).find((b) => !expired(b.expiry) && b.qty > 0);
export type Flag = "expired" | "low" | "soon";
export function flags(i: Item): Flag[] {
  const f: Flag[] = [];
  if (i.batches.some((b) => expired(b.expiry) && b.qty > 0)) f.push("expired");
  if (usable(i) <= i.reorder) f.push("low");
  if (i.batches.some((b) => !expired(b.expiry) && b.qty > 0 && daysFrom(TODAY, b.expiry) <= 60)) f.push("soon");
  return f;
}
export const FLAG_NAME: Record<Flag, string> = { expired: "Expired stock", low: "Low", soon: "Expires within 60 days" };

function take(s: Clinic, itemId: Id, qty: number, why: string): { s: Clinic; from: string[] } | null {
  const item = s.items.find((i) => i.id === itemId);
  if (!item || usable(item) < qty) return null;
  let need = qty;
  const from: string[] = [];
  const moves: Clinic["stock"] = [];
  const batches = item.batches.map((b) => ({ ...b }));
  for (const b of batches.sort((x, y) => x.expiry.localeCompare(y.expiry))) {
    if (need === 0 || expired(b.expiry) || b.qty === 0) continue;
    const n = Math.min(need, b.qty);
    b.qty -= n;
    need -= n;
    from.push(b.no);
    moves.push({ date: TODAY, item: itemId, batch: b.no, qty: -n, why });
  }
  return { from, s: { ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, batches } : i)), stock: [...moves, ...s.stock] } };
}

function log(s: Clinic, who: User, what: string, patient?: Id): Clinic {
  return { ...s, log: [{ date: TODAY, time: NOW, who: who.id, what, ...(patient ? { patient } : {}) }, ...s.log] };
}
/** Opening a file is written down too, once per person and patient each day. */
export function opened(s: Clinic, id: Id, me: User): Clinic {
  const p = s.patients.find((x) => x.id === id);
  if (!p || !knows(me, p) || s.log.some((l) => l.who === me.id && l.patient === id && l.what.startsWith("Opened"))) return s;
  return log(s, me, `Opened the file of ${p.name}`, id);
}
/** Takes back the last everyday step. The record keeps both the step and the undo. */
export function takeBack(now: Clinic, before: Clinic, say: string, me: User): Clinic {
  return log({ ...before, log: now.log }, me, `Undid: ${say}`);
}
function addInvoice(s: Clinic, pid: Id, lines: Invoice["lines"]): { s: Clinic; id: string } {
  const id = `INV-${String(s.nextInvoice).padStart(4, "0")}`;
  return { id, s: { ...s, nextInvoice: s.nextInvoice + 1, invoices: [...s.invoices, { id, patient: pid, date: TODAY, lines, payments: [] }] } };
}
const setAppt = (s: Clinic, id: Id, change: Partial<Appt>): Clinic => ({ ...s, appts: s.appts.map((a) => (a.id === id ? { ...a, ...change } : a)) });

// ---------- booking ----------
export interface Wish { patient: Id; service: Id; doctor: Id; date: string; start: number; room?: Id }

/** Says in words why a time will not work, or null when it is free. */
export function clash(s: Clinic, w: Wish, ignore?: Id, me?: User): string | null {
  const sv = svc(w.service);
  const doc = DOCTORS.find((x) => x.id === w.doctor);
  if (!doc) return "Choose a doctor.";
  const room = w.room ?? (w.doctor === TENANT ? "r4" : sv.rooms[0]);
  if (!doc.does.includes(sv.id)) return `${doc.short} does not do ${sv.name}.`;
  if (weekday(w.date) === "Sunday") return "The clinic is closed on Sunday.";
  if (doc.off.includes(weekday(w.date))) return `${doc.short} is off on ${weekday(w.date)}.`;
  if (w.start < doc.from || w.start + sv.mins > doc.to) return `${doc.short} works ${clock(doc.from)} to ${clock(doc.to)}.`;
  if (w.date < TODAY || (w.date === TODAY && w.start < NOW)) return "That time has passed.";
  const b = s.blocks.find((x) => x.doctor === w.doctor && x.date === w.date && overlap(x.start, x.mins, w.start, sv.mins));
  if (b) return `${doc.short} is away then (${b.why.toLowerCase()}).`;
  for (const a of s.appts) {
    if (a.id === ignore || a.date !== w.date || a.status === "cancelled" || a.status === "noshow") continue;
    if (!overlap(a.start, a.mins, w.start, sv.mins)) continue;
    // Names stay private from anyone who may not see that visit.
    const with_ = `${me && !sees(me, a) ? "someone" : patient(s, a.patient).name} until ${clock(a.start + a.mins)}`;
    if (a.patient === w.patient) return `${patient(s, a.patient).name} already has a visit at ${clock(a.start)}.`;
    if (a.doctor === w.doctor) return `${doc.short} is with ${with_}.`;
    if (a.room === room) return `The ${roomName(a.room).toLowerCase()} has ${with_}.`;
    if (sv.machine && a.machine === sv.machine) return `The ${machineName(sv.machine)} is in use for ${with_}.`;
  }
  return null;
}
/** The times a doctor is not here on a day, for the diary: hours, weekly off, breaks and leave. */
export function away(s: Clinic, id: Id, date: string): { start: number; mins: number; why: string }[] {
  const doc = DOCTORS.find((x) => x.id === id);
  if (!doc) return [];
  if (doc.off.includes(weekday(date))) return [{ start: 600, mins: 540, why: "Day off" }];
  return [...(doc.from > 600 ? [{ start: 600, mins: doc.from - 600, why: `Starts at ${clock(doc.from).replace(":00", "")}` }] : []), ...s.blocks.filter((b) => b.doctor === id && b.date === date)];
}
export function freeTimes(s: Clinic, w: Omit<Wish, "start">, ignore?: Id): number[] {
  const out: number[] = [];
  for (let t = 600; t < 1140; t += 15) if (!clash(s, { ...w, start: t }, ignore)) out.push(t);
  return out;
}
export const openPack = (s: Clinic, pid: Id, service: Id, date = TODAY): Pack | undefined =>
  s.packs.find((k) => k.patient === pid && k.service === service && spare(s, k) > 0 && k.expiry >= date);

export function book(s: Clinic, w: Wish, who: User): Result {
  const p = s.patients.find((x) => x.id === w.patient);
  if (!p || !knows(who, p)) return no("That patient was not found.");
  if (who.role === "tenant" && w.doctor !== who.id) return no("You can book only for yourself.");
  if (tenantPatient(p) !== (w.doctor === TENANT)) return no(tenantPatient(p) ? `${p.name} is a patient of ${doctorName(TENANT)}. Book with ${doctorName(TENANT)}.` : `${doctorName(TENANT)} sees only patients of the tenant practice.`);
  const why = clash(s, w, undefined, who);
  if (why) return no(why);
  const sv = svc(w.service);
  const pack = openPack(s, w.patient, w.service, w.date);
  const a: Appt = {
    id: `n${s.appts.length + 1}`, patient: w.patient, doctor: w.doctor, room: w.room ?? (w.doctor === TENANT ? "r4" : sv.rooms[0] ?? "r1"),
    service: w.service, date: w.date, start: w.start, mins: sv.mins, status: "booked",
    ...(sv.machine ? { machine: sv.machine } : {}), ...(pack ? { pack: pack.id } : {}),
  };
  const name = patient(s, w.patient).name;
  return yes(log({ ...s, appts: [...s.appts, a] }, who, `Booked ${name}, ${sv.name}, ${when(w.date, w.start)}`, w.patient), `${name} is booked for ${when(w.date, w.start)}`, true);
}
export function move(s: Clinic, id: Id, to: { date: string; start: number; doctor?: Id }, who: User): Result {
  const a = appt(s, id);
  if (!a || !sees(who, a)) return no("That visit was not found.");
  if (a.status !== "booked" && a.status !== "arrived") return no("Only a visit that has not started can move.");
  const doctor = to.doctor ?? a.doctor;
  if ((doctor === TENANT) !== (a.doctor === TENANT)) return no("A visit cannot move between the clinic and the tenant doctor.");
  const room = doctor === TENANT ? "r4" : a.room === "r4" ? svc(a.service).rooms[0] ?? "r1" : a.room;
  const why = clash(s, { patient: a.patient, service: a.service, doctor, room, date: to.date, start: to.start }, id, who);
  if (why) return no(why);
  const name = patient(s, a.patient).name;
  // Someone who was waiting is not waiting for the new time.
  return yes(log(setAppt(s, id, { date: to.date, start: to.start, doctor, room, status: "booked" }), who, `Moved ${name} to ${when(to.date, to.start)}`, a.patient), `${name} moved to ${when(to.date, to.start)}`, true);
}
export interface NewPatient { name: string; mobile: string; age: string; gender: Patient["gender"] | ""; guardian: string; agreed: boolean; notice: boolean; offers: boolean }
/** The first thing that is missing, in words, or null when the form is complete. */
export function missing(f: NewPatient): string | null {
  const years = Number(f.age);
  if (f.name.trim().length < 3) return "Type the full name.";
  if (f.mobile.replace(/\D/g, "").length !== 10) return "A mobile number has 10 digits.";
  if (!/^\d{1,3}$/.test(f.age.trim()) || years > 120) return "Type the age in years.";
  if (!f.gender) return "Choose a gender.";
  if (years < 18 && f.guardian.trim().length < 3) return "Under 18: type the guardian's name.";
  if (years < 18 && !f.agreed) return "Under 18: the guardian must agree first.";
  if (!f.notice) return "Give the privacy notice first.";
  return null;
}
export function addPatient(s: Clinic, f: NewPatient, who: User): { ok: true; s: Clinic; id: Id } | { ok: false; say: string } {
  const say = missing(f);
  if (say) return { ok: false, say };
  const n = s.patients.length + 1, name = f.name.trim(), minor = Number(f.age) < 18;
  const p: Patient = {
    id: `p${n}`, no: `SS-${String(n).padStart(4, "0")}`, name, age: Number(f.age), gender: f.gender || "X", mobile: f.mobile.trim(), allergies: [], concern: "To be recorded",
    source: who.role === "tenant" ? "Tenant doctor" : "Walk-in", since: TODAY, consents: [], offers: f.offers, ...(minor ? { guardian: `${f.guardian.trim()}, consent given` } : {}),
  };
  return { ok: true, id: p.id, s: log({ ...s, patients: [...s.patients, p] }, who, `Added ${name}`, p.id) };
}

// ---------- the visit ----------
const busy = (s: Clinic, a: Appt): Appt | undefined => s.appts.find((x) => x.id !== a.id && x.date === a.date && x.status === "inroom" && (x.room === a.room || x.doctor === a.doctor));
/** Why the next person cannot start yet, or null. */
export function hold(s: Clinic, id: Id): string | null {
  const a = appt(s, id), other = a && busy(s, a);
  return a && other ? `Finish ${patient(s, other.patient).name} first. ${other.room === a.room ? `The ${roomName(a.room).toLowerCase()} is in use.` : `${doctorName(a.doctor)} is still busy.`}` : null;
}
/** Check in and start. Finishing needs the doctor's own words, so it has its own form. */
export function step(s: Clinic, id: Id, who: User): Result {
  const a = appt(s, id);
  if (!a || !sees(who, a)) return no("That visit was not found.");
  if (a.date !== TODAY) return no("Only a visit of today can start.");
  const name = patient(s, a.patient).name;
  if (a.status === "booked") return yes(log(setAppt(s, id, { status: "arrived" }), who, `Checked in ${name}`, a.patient), `${name} is checked in`, true);
  if (!treats(who, a)) return no(`Only ${doctorName(a.doctor)} can do this.`);
  if (a.status === "arrived") {
    const wait = hold(s, id);
    if (wait) return no(wait);
    if (!consented(s, a)) return no(`${name} has not signed the consent for ${svc(a.service).name}.`);
    return yes(log(setAppt(s, id, { status: "inroom" }), who, `Started ${name}`, a.patient), `${name} is in the ${roomName(a.room).toLowerCase()}`, true);
  }
  if (a.status === "inroom") return no("Write how it went, then finish.");
  return no("This visit is already closed.");
}
/** Records that the patient, or the guardian of a minor, signed for this treatment. */
export function agree(s: Clinic, id: Id, signed: boolean, who: User): Result {
  const a = appt(s, id);
  if (!a || !sees(who, a)) return no("That visit was not found.");
  if (!treats(who, a)) return no(`Only ${doctorName(a.doctor)} can record this consent.`);
  if (!signed) return no("The form must be signed first.");
  const p = patient(s, a.patient), sv = svc(a.service);
  if (p.consents.includes(sv.id)) return no("This consent is already on file.");
  const n = { ...s, patients: s.patients.map((x) => (x.id === p.id ? { ...x, consents: [...x.consents, sv.id] } : x)) };
  return yes(log(n, who, `Recorded consent of ${p.name} for ${sv.name}`, p.id), `Consent for ${sv.name} is on file`);
}

export type Skin = "none" | "mild" | "other";
export const SKIN: Record<Skin, string> = { none: "No reaction", mild: "Mild redness", other: "Other reaction" };
export interface Outcome { skin: Skin | null; action: string; note: string }
/** What is still missing from the record of how it went, or null. */
export function unsaid(a: Appt, o: Outcome): string | null {
  if (svc(a.service).uses.length === 0) return null;
  if (!o.skin) return "Choose how the skin reacted.";
  if (o.skin === "other" && o.action.trim().length < 3) return "Write what happened and what you did.";
  return null;
}
/** What finishing will do, shown before the doctor confirms. */
export function willDo(s: Clinic, a: Appt): string {
  if (a.doctor === TENANT) return `${doctorName(TENANT)} bills this visit. Nothing goes on the clinic's books.`;
  const k = s.packs.find((x) => x.id === a.pack);
  if (k && left(k) > 0 && k.expiry >= TODAY) return `Takes 1 session off the package. ${plural(left(k) - 1, "session")} will be left.`;
  return k ? "The package has no session to use, so this makes a bill." : "Makes the bill for reception.";
}
/** Finishing does the paperwork: record, package session, consumables, bill and follow-up tasks. Safe to call twice. */
export function finish(s: Clinic, id: Id, who: User, o: Outcome): Result {
  const a = appt(s, id);
  if (!a || !sees(who, a)) return no("That visit was not found.");
  if (!treats(who, a)) return no(`Only ${doctorName(a.doctor)} can finish this visit.`);
  if (a.status === "done") return no("This session is already finished. Nothing was deducted again.");
  if (a.status !== "inroom") return no("Start the visit first.");
  const gap = unsaid(a, o);
  if (gap) return no(gap);
  const sv: Service = svc(a.service);
  const name = patient(s, a.patient).name;
  // Only words the doctor chose or typed go into the record.
  const note = [o.skin && sv.uses.length ? `${SKIN[o.skin]}${o.skin === "other" ? `: ${o.action.trim().replace(/\.$/, "")}` : ""}.` : "", o.note.trim()].filter(Boolean).join(" ");
  const done: Partial<Appt> = { status: "done", by: who.id, ...(note ? { note } : {}) };
  const tail = who.id === a.doctor ? "" : ` for ${doctorName(a.doctor)}`;
  if (a.doctor === TENANT) return yes(log(setAppt(s, id, done), who, `Finished ${name}, ${sv.name}`, a.patient), `${name} is done`);
  let n = s;
  for (const u of sv.uses) {
    const r = take(n, u.item, u.qty, `Used for ${name}`);
    if (!r) return no(`Not enough ${s.items.find((i) => i.id === u.item)?.name.toLowerCase() ?? "stock"} to finish this session.`);
    n = r.s;
  }
  const pack = n.packs.find((k) => k.id === a.pack);
  let say: string;
  if (pack && !pack.used.includes(id) && left(pack) > 0 && pack.expiry >= TODAY) {
    n = { ...n, packs: n.packs.map((k) => (k.id === pack.id ? { ...k, used: [...k.used, id] } : k)) };
    say = `${name} is done. ${plural(left(pack) - 1, "session")} left in the package`;
    n = setAppt(n, id, done);
  } else {
    const r = addInvoice(n, a.patient, [{ label: sv.name, qty: 1, paise: sv.paise }]);
    n = setAppt(r.s, id, { ...done, invoice: r.id });
    say = can(who.role, "money") ? `${name} is done. The bill for ${inr(sv.paise)} is ready` : `${name} is done. Reception has the bill`;
  }
  if (sv.uses.length > 0) {
    const f = [7, 30].map((k) => ({ id: `f${id}-${k}`, patient: a.patient, why: `${k} days after ${sv.name}`, date: addDays(TODAY, k), done: false }));
    n = { ...n, follows: [...n.follows, ...f] };
  }
  return yes(log(n, who, `Finished ${name}, ${sv.name}${tail}`, a.patient), say);
}
export function close(s: Clinic, id: Id, as: "noshow" | "cancelled", who: User): Result {
  const a = appt(s, id);
  if (!a || !sees(who, a)) return no("That visit was not found.");
  if (a.status !== "booked" && a.status !== "arrived") return no("Only a visit that has not started can close this way.");
  if (as === "noshow" && a.status === "arrived") return no("This person is here. Cancel the visit if they leave.");
  if (as === "noshow" && !late(a)) return no("The visit is not due yet.");
  const name = patient(s, a.patient).name;
  return yes(log(setAppt(s, id, { status: as }), who, `${STATUS[as]}: ${name}`, a.patient), as === "noshow" ? `${name} marked as a no-show` : `${name}'s visit is cancelled`, true);
}

// ---------- money ----------
export function pay(s: Clinic, id: Id, paise: number, mode: Mode, who: User): Result {
  const i = s.invoices.find((x) => x.id === id);
  if (!can(who.role, "money")) return no("Doctors do not take payments. Ask reception.");
  if (!i || i.cancelled) return no("That bill is not open.");
  if (!Number.isInteger(paise) || paise <= 0) return no("Enter an amount above ₹0.");
  if (paise > due(i)) return no(`Only ${inr(due(i))} is due on this bill.`);
  const rest = due(i) - paise;
  const n = { ...s, invoices: s.invoices.map((x) => (x.id === id ? { ...x, payments: [...x.payments, { paise, mode, date: TODAY, time: NOW }] } : x)) };
  return yes(log(n, who, `Took ${inr(paise)} by ${mode} on ${id}`, i.patient), rest === 0 ? `${inr(paise)} received. ${id} is fully paid` : `${inr(paise)} received. ${inr(rest)} still due`);
}
export function cancelInvoice(s: Clinic, id: Id, reason: string, who: User): Result {
  if (!can(who.role, "cancelInvoice")) return no("Only the owner can cancel a bill.");
  if (!reason.trim()) return no("Give a reason first.");
  const i = s.invoices.find((x) => x.id === id);
  if (!i || i.cancelled) return no("That bill is already cancelled.");
  if (paid(i) > 0) return no("Money was taken on this bill. It needs a refund, which is in the full build.");
  return yes(log({ ...s, invoices: s.invoices.map((x) => (x.id === id ? { ...x, cancelled: reason.trim() } : x)) }, who, `Cancelled ${id}: ${reason.trim()}`, i.patient), `${id} is cancelled and keeps its number`);
}
/** Medicines go only to the clinic's own patients who hold a prescription from the last 90 days. */
export const mayBuy = (s: Clinic, i: Item, pid: Id): boolean => i.kind !== "Medicine" || s.rx.some((x) => x.patient === pid && daysFrom(x.date, TODAY) <= 90 && x.lines.some((l) => l.item === i.id));
/** What the seller must know. Reception is told to ask, not told the allergy. */
export function saleWarning(s: Clinic, itemId: Id, pid: Id, me: User): string | null {
  const i = s.items.find((x) => x.id === itemId), p = s.patients.find((x) => x.id === pid);
  if (!i || !p) return null;
  if (!mayBuy(s, i, pid)) return `${i.name} is a medicine. ${p.name} has no prescription for it from the last 90 days.`;
  const w = warnings(p, [i])[0];
  return !w ? null : writes(me, p) ? w : `Ask the doctor before you sell this to ${p.name}.`;
}
export function sell(s: Clinic, itemId: Id, qty: number, pid: Id, who: User): Result {
  const item = s.items.find((i) => i.id === itemId);
  if (!item) return no("That item was not found.");
  if (!can(who.role, "money")) return no("Doctors do not sell stock. Ask reception.");
  if (item.kind === "Consumable") return no("Treatments use this up. It is not for sale.");
  if (!s.patients.some((p) => p.id === pid)) return no("Choose the patient first.");
  const warn = saleWarning(s, itemId, pid, who);
  if (warn && (!mayBuy(s, item, pid) || !writes(who, patient(s, pid)))) return no(warn);
  const r = take(s, itemId, qty, `Sold to ${patient(s, pid).name}`);
  if (!r) return no(`Only ${plural(usable(item), item.unit)} of ${item.name} can be sold. Expired stock is blocked.`);
  const b = addInvoice(r.s, pid, [{ label: item.name, qty, paise: item.paise }]);
  return yes(log(b.s, who, `Sold ${qty} × ${item.name} from batch ${r.from.join(", ")}`, pid), `Taken from batch ${r.from.join(" and ")}. Bill ${b.id} is ready`);
}
export function bin(s: Clinic, itemId: Id, batch: string, who: User): Result {
  if (!can(who.role, "adjust")) return no("Only the owner can write off stock.");
  const item = s.items.find((i) => i.id === itemId);
  const b = item?.batches.find((x) => x.no === batch);
  if (!item || !b || !expired(b.expiry)) return no("Only expired stock can be written off here.");
  const n: Clinic = {
    ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, batches: i.batches.filter((x) => x.no !== batch) } : i)),
    stock: [{ date: TODAY, item: itemId, batch, qty: -b.qty, why: "Expired, written off" }, ...s.stock],
  };
  return yes(log(n, who, `Wrote off ${b.qty} × ${item.name}, batch ${batch}`), `Batch ${batch} is written off`);
}

// ---------- prescriptions ----------
export function warnings(p: Patient, items: Item[]): string[] {
  return items.flatMap((i) => i.contains.filter((c) => p.allergies.includes(c)).map((c) => `${i.name} contains ${c.toLowerCase()}. ${p.name} is allergic to it.`));
}
/** A doctor prescribes only medicines of the system they are registered in. Products are open to all. */
export const mayPrescribe = (me: User, i: Item): boolean => i.kind !== "Medicine" || Boolean(DOCTORS.find((x) => x.id === me.id)?.does.includes("homeo"));
export const signature = (id: Id): string => { const x = DOCTORS.find((y) => y.id === id); return x ? `${x.name}, ${x.qual}, Reg. no. ${x.reg}` : ""; };
export function prescribe(s: Clinic, pid: Id, items: Id[], advice: string, follow: string, who: User, checked = false): Result {
  if (!can(who.role, "clinical")) return no("Reception cannot write prescriptions.");
  const p = s.patients.find((x) => x.id === pid);
  if (!p || !writes(who, p)) return no("That patient was not found.");
  const chosen = items.flatMap((id) => s.items.filter((i) => i.id === id));
  if (chosen.length === 0) return no("Add at least one medicine or product.");
  const outside = chosen.find((i) => !mayPrescribe(who, i));
  if (outside) return no(`${outside.name} is a homeopathic medicine. Only a registered homeopath can prescribe it.`);
  const warn = warnings(p, chosen)[0];
  if (warn && !checked) return no(warn);
  const before = s.rx.filter((x) => x.patient === pid && x.date === TODAY && x.doctor === who.id).length;
  const rx: Rx = { id: `rx${s.rx.length + 1}`, patient: pid, doctor: who.id, date: TODAY, version: before + 1, lines: chosen.map((i) => ({ item: i.id, name: i.name, dose: i.dose })), advice, follow };
  return yes(log({ ...s, rx: [rx, ...s.rx] }, who, `Finalised prescription for ${p.name}${warn ? ", allergy checked" : ""}`, pid), `Prescription for ${p.name} is final and locked`);
}
export function tick(s: Clinic, id: Id, who: User): Result {
  const f = s.follows.find((x) => x.id === id);
  if (!f || !knows(who, patient(s, f.patient))) return no("That follow-up was not found.");
  const name = patient(s, f.patient).name;
  return yes(log({ ...s, follows: s.follows.map((x) => (x.id === id ? { ...x, done: true } : x)) }, who, `Called ${name}: ${f.why}`, f.patient), `Follow-up with ${name} is done`, true);
}

// ---------- the patient's story ----------
export interface Moment { id: string; date: string; time: number; kind: "visit" | "bill" | "payment" | "rx" | "package"; title: string; detail: string; status?: Appt["status"] }
export function story(s: Clinic, pid: Id, me: User): Moment[] {
  const role = me.role;
  const m: Moment[] = [];
  for (const a of s.appts) if (a.patient === pid) m.push({
    id: a.id, date: a.date, time: a.start, kind: "visit", title: svc(a.service).name, status: a.status,
    detail: [STATUS[a.status], `${doctorName(a.doctor)}${a.by && a.by !== a.doctor ? `, recorded by ${doctorName(a.by)}` : ""}`,
      a.note ?? (a.doctor === TENANT && role === "owner" && a.status === "done" ? "Notes stay with the tenant doctor." : "")].filter(Boolean).join(". ").replace(/\.\./g, "."),
  });
  if (can(role, "clinical")) for (const x of s.rx) if (x.patient === pid) m.push({ id: x.id, date: x.date, time: x.date === TODAY ? NOW : 700, kind: "rx", title: x.version > 1 ? `Prescription, version ${x.version}` : "Prescription", detail: `${x.lines.map((l) => l.name).join(", ")}. Signed by ${signature(x.doctor)}` });
  if (can(role, "money")) {
    for (const i of s.invoices) if (i.patient === pid) {
      const k = s.packs.find((p) => p.invoice === i.id);
      m.push({ id: i.id, date: i.date, time: 1200, kind: k ? "package" : "bill", title: k ? k.name : `${i.id}, ${i.lines.map((l) => l.label).join(", ")}`, detail: i.cancelled ? `Cancelled: ${i.cancelled}` : due(i) > 0 ? `${inr(total(i))}, ${inr(due(i))} due` : `${inr(total(i))}, paid` });
    }
  }
  return m.sort((a, b) => b.date.localeCompare(a.date) || b.time - a.time);
}
export type Who = User;
export { DOCTORS, MACHINES, ROOMS, SERVICES, svc, TENANT, USERS };
