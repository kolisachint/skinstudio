import type { Appt, Clinic, Id, Invoice, Item, Mode, Pack, Patient, Role, Rx, Service } from "./types";
import { DOCTORS, MACHINES, overlap, ROOMS, SERVICES, svc } from "./seed";
import { addDays, clock, daysFrom, inr, NOW, plural, TODAY, when } from "./format";

// The clinic's rules, with no screen code. All three prototypes share this file,
// so they differ only in design. Every action returns a new state or a plain-language refusal.

export type Result = { ok: true; s: Clinic; say: string } | { ok: false; say: string };
const no = (say: string): Result => ({ ok: false, say });
const yes = (s: Clinic, say: string): Result => ({ ok: true, s, say });

export type Right = "clinical" | "money" | "stock" | "cancelInvoice" | "revenue";
const RIGHTS: Record<Role, Right[]> = {
  owner: ["clinical", "money", "stock", "cancelInvoice", "revenue"],
  doctor: ["clinical"],
  reception: ["money", "stock"],
};
export const can = (role: Role, right: Right): boolean => RIGHTS[role].includes(right);
export const ROLE_NAME: Record<Role, string> = { owner: "Owner", doctor: "Doctor", reception: "Reception" };

// ---------- looking things up ----------
export function patient(s: Clinic, id: Id): Patient {
  const p = s.patients.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown patient ${id}`);
  return p;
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
/** One button per visit: the only sensible next step, instead of a list of seven statuses. */
export function nextStep(a: Appt): string | null {
  if (a.date !== TODAY) return null;
  if (a.status === "booked") return "Check in";
  if (a.status === "arrived") return "Start";
  if (a.status === "inroom") return "Finish";
  return null;
}

/** Who needs this person's attention first. Doctors see their room; reception sees the desk. */
export type Turn = { kind: "visit"; appt: Appt } | { kind: "bill"; invoice: Invoice };
export function turns(s: Clinic, role: Role): Turn[] {
  const t = day(s, TODAY);
  const visits = t.filter((a) => a.status === "booked" || a.status === "arrived" || a.status === "inroom");
  const rank = (a: Appt): number => {
    if (role === "reception") return a.status === "booked" ? 0 : 2;
    const over = a.status === "inroom" && a.start + a.mins <= NOW;
    // Someone whose room or doctor is still busy cannot be next, however long they have waited.
    if (a.status === "arrived") return step(s, a.id, role).ok ? 1 : 3;
    return over ? 0 : a.status === "inroom" ? 2 : 4;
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

function log(s: Clinic, who: Role, what: string): Clinic {
  return { ...s, log: [{ date: TODAY, time: NOW, who, what }, ...s.log] };
}
function addInvoice(s: Clinic, pid: Id, lines: Invoice["lines"]): { s: Clinic; id: string } {
  const id = `INV-${String(s.nextInvoice).padStart(4, "0")}`;
  return { id, s: { ...s, nextInvoice: s.nextInvoice + 1, invoices: [...s.invoices, { id, patient: pid, date: TODAY, lines, payments: [] }] } };
}
const setAppt = (s: Clinic, id: Id, change: Partial<Appt>): Clinic => ({ ...s, appts: s.appts.map((a) => (a.id === id ? { ...a, ...change } : a)) });

// ---------- booking ----------
export interface Wish { patient: Id; service: Id; doctor: Id; date: string; start: number; room?: Id }

/** Says in words why a time will not work, or null when it is free. */
export function clash(s: Clinic, w: Wish, ignore?: Id): string | null {
  const sv = svc(w.service);
  const doc = DOCTORS.find((x) => x.id === w.doctor);
  if (!doc) return "Choose a doctor.";
  const room = w.room ?? (w.doctor === "me" ? "r4" : sv.rooms[0]);
  if (w.doctor === "me" && sv.id !== "consult") return `${doc.short} only takes consultations.`;
  if (w.start < doc.from || w.start + sv.mins > doc.to) return `${doc.short} works ${clock(doc.from)} to ${clock(doc.to)}.`;
  if (w.date < TODAY || (w.date === TODAY && w.start < NOW)) return "That time has passed.";
  if (new Date(`${w.date}T00:00:00Z`).getUTCDay() === 0) return "The clinic is closed on Sunday.";
  const b = s.blocks.find((x) => x.doctor === w.doctor && x.date === w.date && overlap(x.start, x.mins, w.start, sv.mins));
  if (b) return `${doc.short} is away then (${b.why.toLowerCase()}).`;
  for (const a of s.appts) {
    if (a.id === ignore || a.date !== w.date || a.status === "cancelled" || a.status === "noshow") continue;
    if (!overlap(a.start, a.mins, w.start, sv.mins)) continue;
    const with_ = `${patient(s, a.patient).name} until ${clock(a.start + a.mins)}`;
    if (a.patient === w.patient) return `${patient(s, a.patient).name} already has a visit at ${clock(a.start)}.`;
    if (a.doctor === w.doctor) return `${doc.short} is with ${with_}.`;
    if (a.room === room) return `The ${roomName(a.room).toLowerCase()} has ${with_}.`;
    if (sv.machine && a.machine === sv.machine) return `The ${machineName(sv.machine)} is in use for ${with_}.`;
  }
  return null;
}
export function freeTimes(s: Clinic, w: Omit<Wish, "start">, ignore?: Id): number[] {
  const out: number[] = [];
  for (let t = 600; t < 1140; t += 15) if (!clash(s, { ...w, start: t }, ignore)) out.push(t);
  return out;
}
export const openPack = (s: Clinic, pid: Id, service: Id): Pack | undefined =>
  s.packs.find((k) => k.patient === pid && k.service === service && left(k) > 0 && k.expiry >= TODAY);

export function book(s: Clinic, w: Wish, who: Role): Result {
  const why = clash(s, w);
  if (why) return no(why);
  const sv = svc(w.service);
  const pack = openPack(s, w.patient, w.service);
  const a: Appt = {
    id: `n${s.appts.length + 1}`, patient: w.patient, doctor: w.doctor, room: w.room ?? (w.doctor === "me" ? "r4" : sv.rooms[0] ?? "r1"),
    service: w.service, date: w.date, start: w.start, mins: sv.mins, status: "booked",
    ...(sv.machine ? { machine: sv.machine } : {}), ...(pack ? { pack: pack.id } : {}),
  };
  const name = patient(s, w.patient).name;
  return yes(log({ ...s, appts: [...s.appts, a] }, who, `Booked ${name}, ${sv.name}, ${when(w.date, w.start)}`), `${name} is booked for ${when(w.date, w.start)}`);
}
export function move(s: Clinic, id: Id, to: { date: string; start: number; doctor?: Id }, who: Role): Result {
  const a = appt(s, id);
  if (!a) return no("That visit was not found.");
  if (a.status !== "booked" && a.status !== "arrived") return no("Only a visit that has not started can move.");
  const doctor = to.doctor ?? a.doctor;
  const room = doctor === "me" ? "r4" : a.room === "r4" ? svc(a.service).rooms[0] ?? "r1" : a.room;
  const why = clash(s, { patient: a.patient, service: a.service, doctor, room, date: to.date, start: to.start }, id);
  if (why) return no(why);
  const name = patient(s, a.patient).name;
  return yes(log(setAppt(s, id, { date: to.date, start: to.start, doctor, room }), who, `Moved ${name} to ${when(to.date, to.start)}`), `${name} moved to ${when(to.date, to.start)}`);
}
export function addPatient(s: Clinic, name: string, mobile: string): { s: Clinic; id: Id } {
  const n = s.patients.length + 1;
  const p: Patient = { id: `p${n}`, no: `SS-${String(n).padStart(4, "0")}`, name: name.trim(), age: 0, gender: "F", mobile, allergies: [], concern: "To be recorded", source: "Walk-in", since: TODAY };
  return { id: p.id, s: { ...s, patients: [...s.patients, p] } };
}

// ---------- the visit ----------
export function step(s: Clinic, id: Id, who: Role): Result {
  const a = appt(s, id);
  if (!a) return no("That visit was not found.");
  const name = patient(s, a.patient).name;
  if (a.status === "booked") return yes(log(setAppt(s, id, { status: "arrived" }), who, `Checked in ${name}`), `${name} is checked in`);
  if (a.status === "arrived") {
    const other = s.appts.find((x) => x.id !== id && x.date === a.date && x.status === "inroom" && (x.room === a.room || x.doctor === a.doctor));
    if (other) return no(`Finish ${patient(s, other.patient).name} first. ${other.room === a.room ? `The ${roomName(a.room).toLowerCase()} is in use.` : `${doctorName(a.doctor)} is still busy.`}`);
    return yes(log(setAppt(s, id, { status: "inroom" }), who, `Started ${name}`), `${name} is in the ${roomName(a.room).toLowerCase()}`);
  }
  if (a.status === "inroom") return finish(s, id, who);
  return no("This visit is already closed.");
}
/** Finishing does the paperwork: package session, consumables, bill and follow-up tasks. Safe to call twice. */
export function finish(s: Clinic, id: Id, who: Role): Result {
  const a = appt(s, id);
  if (!a) return no("That visit was not found.");
  if (a.status === "done") return no("This session is already finished. Nothing was deducted again.");
  const sv: Service = svc(a.service);
  const name = patient(s, a.patient).name;
  let n = s;
  for (const u of sv.uses) {
    const r = take(n, u.item, u.qty, `Used for ${name}`);
    if (!r) return no(`Not enough ${s.items.find((i) => i.id === u.item)?.name.toLowerCase() ?? "stock"} to finish this session.`);
    n = r.s;
  }
  const pack = n.packs.find((k) => k.id === a.pack);
  let say: string;
  if (pack && !pack.used.includes(id)) {
    n = { ...n, packs: n.packs.map((k) => (k.id === pack.id ? { ...k, used: [...k.used, id] } : k)) };
    say = `${name} is done. ${plural(left(pack) - 1, "session")} left in the package`;
    n = setAppt(n, id, { status: "done", note: "Tolerated well. No adverse reaction." });
  } else {
    const r = addInvoice(n, a.patient, [{ label: sv.name, qty: 1, paise: sv.paise }]);
    n = setAppt(r.s, id, { status: "done", invoice: r.id, note: "Tolerated well. No adverse reaction." });
    say = can(who, "money") ? `${name} is done. The bill for ${inr(sv.paise)} is ready` : `${name} is done. Reception has the bill`;
  }
  if (sv.uses.length > 0) {
    const f = [7, 30].map((k) => ({ id: `f${id}-${k}`, patient: a.patient, why: `${k} days after ${sv.name}`, date: addDays(TODAY, k), done: false }));
    n = { ...n, follows: [...n.follows, ...f] };
  }
  return yes(log(n, who, `Finished ${name}, ${sv.name}`), say);
}
export function close(s: Clinic, id: Id, as: "noshow" | "cancelled", who: Role): Result {
  const a = appt(s, id);
  if (!a || (a.status !== "booked" && a.status !== "arrived")) return no("Only a visit that has not started can close this way.");
  const name = patient(s, a.patient).name;
  return yes(log(setAppt(s, id, { status: as }), who, `${STATUS[as]}: ${name}`), as === "noshow" ? `${name} marked as a no-show` : `${name}'s visit is cancelled`);
}

// ---------- money ----------
export function pay(s: Clinic, id: Id, paise: number, mode: Mode, who: Role): Result {
  const i = s.invoices.find((x) => x.id === id);
  if (!can(who, "money")) return no("Doctors do not take payments. Ask reception.");
  if (!i || i.cancelled) return no("That bill is not open.");
  if (!Number.isInteger(paise) || paise <= 0) return no("Enter an amount above ₹0.");
  if (paise > due(i)) return no(`Only ${inr(due(i))} is due on this bill.`);
  const rest = due(i) - paise;
  const n = { ...s, invoices: s.invoices.map((x) => (x.id === id ? { ...x, payments: [...x.payments, { paise, mode, date: TODAY, time: NOW }] } : x)) };
  return yes(log(n, who, `Took ${inr(paise)} by ${mode} on ${id}`), rest === 0 ? `${inr(paise)} received. ${id} is fully paid` : `${inr(paise)} received. ${inr(rest)} still due`);
}
export function cancelInvoice(s: Clinic, id: Id, reason: string, who: Role): Result {
  if (!can(who, "cancelInvoice")) return no("Only the owner can cancel a bill.");
  if (!reason.trim()) return no("Give a reason first.");
  const i = s.invoices.find((x) => x.id === id);
  if (!i || i.cancelled) return no("That bill is already cancelled.");
  if (paid(i) > 0) return no("Money was taken on this bill. It needs a refund, which is in the full build.");
  return yes(log({ ...s, invoices: s.invoices.map((x) => (x.id === id ? { ...x, cancelled: reason.trim() } : x)) }, who, `Cancelled ${id}: ${reason.trim()}`), `${id} is cancelled and keeps its number`);
}
export function sell(s: Clinic, itemId: Id, qty: number, pid: Id, who: Role): Result {
  const item = s.items.find((i) => i.id === itemId);
  if (!item) return no("That item was not found.");
  if (!can(who, "money")) return no("Doctors do not sell stock. Ask reception.");
  const r = take(s, itemId, qty, `Sold to ${patient(s, pid).name}`);
  if (!r) return no(`Only ${plural(usable(item), item.unit)} of ${item.name} can be sold. Expired stock is blocked.`);
  const b = addInvoice(r.s, pid, [{ label: item.name, qty, paise: item.paise }]);
  return yes(log(b.s, who, `Sold ${qty} × ${item.name} from batch ${r.from.join(", ")}`), `Taken from batch ${r.from.join(" and ")}. Bill ${b.id} is ready`);
}
export function bin(s: Clinic, itemId: Id, batch: string, who: Role): Result {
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
export function prescribe(s: Clinic, pid: Id, items: Id[], advice: string, follow: string, who: Role): Result {
  if (!can(who, "clinical")) return no("Reception cannot write prescriptions.");
  const chosen = items.flatMap((id) => s.items.filter((i) => i.id === id));
  if (chosen.length === 0) return no("Add at least one medicine or product.");
  const before = s.rx.filter((x) => x.patient === pid && x.date === TODAY).length;
  const rx: Rx = { id: `rx${s.rx.length + 1}`, patient: pid, doctor: who === "doctor" ? "ro" : "an", date: TODAY, version: before + 1, lines: chosen.map((i) => ({ item: i.id, name: i.name, dose: i.dose })), advice, follow };
  const name = patient(s, pid).name;
  return yes(log({ ...s, rx: [rx, ...s.rx] }, who, `Finalised prescription for ${name}`), `Prescription for ${name} is final and locked`);
}
export function tick(s: Clinic, id: Id): Result {
  const f = s.follows.find((x) => x.id === id);
  if (!f) return no("That follow-up was not found.");
  return yes({ ...s, follows: s.follows.map((x) => (x.id === id ? { ...x, done: true } : x)) }, `Follow-up with ${patient(s, f.patient).name} is done`);
}

// ---------- the patient's story ----------
export interface Moment { id: string; date: string; time: number; kind: "visit" | "bill" | "payment" | "rx" | "package"; title: string; detail: string; status?: Appt["status"] }
export function story(s: Clinic, pid: Id, role: Role): Moment[] {
  const m: Moment[] = [];
  for (const a of s.appts) if (a.patient === pid) m.push({
    id: a.id, date: a.date, time: a.start, kind: "visit", title: svc(a.service).name, status: a.status,
    detail: [STATUS[a.status], doctorName(a.doctor), can(role, "clinical") && a.note ? a.note : ""].filter(Boolean).join(". ").replace(/\.\./g, "."),
  });
  if (can(role, "clinical")) for (const x of s.rx) if (x.patient === pid) m.push({ id: x.id, date: x.date, time: x.date === TODAY ? NOW : 700, kind: "rx", title: x.version > 1 ? `Prescription, version ${x.version}` : "Prescription", detail: x.lines.map((l) => l.name).join(", ") });
  if (can(role, "money")) {
    for (const i of s.invoices) if (i.patient === pid) {
      const k = s.packs.find((p) => p.invoice === i.id);
      m.push({ id: i.id, date: i.date, time: 1200, kind: k ? "package" : "bill", title: k ? k.name : `${i.id}, ${i.lines.map((l) => l.label).join(", ")}`, detail: i.cancelled ? `Cancelled: ${i.cancelled}` : due(i) > 0 ? `${inr(total(i))}, ${inr(due(i))} due` : `${inr(total(i))}, paid` });
    }
  }
  return m.sort((a, b) => b.date.localeCompare(a.date) || b.time - a.time);
}
export { DOCTORS, MACHINES, ROOMS, SERVICES, svc };
