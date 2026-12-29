import { type ARow, can, type Ctx, doctorName, doctors, doctorsFor, door, type DRow, log, patient, reads, seesAllergies, settings, takeBack, treats, undoable, visit, visitSql, writes, tenantDoctor } from "./access";
import { addDays, clock, date, dmy, type Db, type Id, type In, int, isDate, list, need, no, opt, str, weekday, yes } from "./kit";
import { STATUS } from "./words";
import { quiet } from "./asks";
import { call, freePlan, openDay, planFor, settle, type Slip, slip, takePlan } from "./flow";
import { cover } from "./visits";

// The diary: free times, bookings, check in, no-shows and leave.

export { STATUS };
const OPEN = ["booked", "confirmed", "arrived"];
export interface SRow { id: number; name: string; mins: number; paise: number; rooms: number[]; machine: number | null; treatment: boolean; homeo: boolean; uses: { item: number; qty: number }[]; gst: number | null; active: boolean }
export async function services(db: Db): Promise<SRow[]> {
  return (await db.all("select * from services order by id")).map((r) => ({
    id: r["id"] as number, name: r["name"] as string, mins: r["mins"] as number, paise: r["paise"] as number, rooms: list<number>(r["rooms"]), machine: r["machine"] as number | null,
    treatment: r["treatment"] === 1, homeo: r["homeo"] === 1, uses: list<{ item: number; qty: number }>(r["uses"]), gst: r["gst"] as number | null, active: r["active"] === 1,
  }));
}
export const service = async (db: Db, id: Id): Promise<SRow> => (await services(db)).find((s) => s.id === id) ?? no("Choose a treatment.");
const names = async (db: Db, t: "rooms" | "machines") => new Map((await db.all<{ id: number; name: string }>(`select id, name from ${t}`)).map((r) => [r.id, r.name]));
const when = (c: Ctx, d: string, start: number) => `${d === c.now.date ? "today" : d.split("-").reverse().join("-")} at ${clock(start)}`;

export interface Wish { patient: Id; service: Id; doctor: Id; date: string; start: number; mins?: number; plan?: Id | null }
interface Busy { doctor: number; room: number; machine: number | null; patient: number; start: number; mins: number; name: string; id: number }
export const overlaps = (a: number, am: number, b: number, bm: number) => a < b + bm && b < a + am;
const busyOn = async (db: Db, d: string) => await db.all<Busy & Record<string, never>>("select a.id, a.doctor, a.room, a.machine, a.patient, a.start, a.mins, p.name from appts a join patients p on p.id = a.patient where a.date = ? and a.status not in ('cancelled','noshow')", d);

/** When a doctor is not here on a day: before and after hours, days off, breaks and leave. */
export async function away(db: Db, d: DRow, on: string): Promise<{ id: number; start: number; mins: number; why: string }[]> {
  const s = await settings(db);
  if (d.off.includes(weekday(on))) return [{ id: 0, start: s.open, mins: s.close - s.open, why: "Day off" }];
  const out = await db.all<{ id: number; start: number; mins: number; why: string }>("select id, start, mins, why from blocks where doctor = ? and date = ? order by start", d.id, on);
  if (d.start > s.open) out.unshift({ id: 0, start: s.open, mins: d.start - s.open, why: `Starts at ${clock(d.start).replace(":00", "")}` });
  if (d.stop < s.close) out.push({ id: 0, start: d.stop, mins: s.close - d.stop, why: "Gone" });
  return out;
}
/** Everything that decides whether a time on one day is free, read once. */
interface Board { date: string; open: number; close: number; closed: string[]; now: Ctx["now"]; docs: DRow[]; services: SRow[]; rooms: { id: number; name: string; tenant: number }[]; machines: Map<number, string>; blocks: { doctor: number; start: number; mins: number; why: string }[]; busy: Busy[] }
export async function board(c: Ctx, on: string): Promise<Board> {
  const s = await settings(c.db);
  return {
    date: on, open: s.open, close: s.close, closed: s.closed, now: c.now, docs: await doctorsFor(c), services: await services(c.db), machines: await names(c.db, "machines"), busy: await busyOn(c.db, on),
    rooms: await c.db.all<{ id: number; name: string; tenant: number }>("select id, name, tenant from rooms where active = 1 order by id"),
    blocks: await c.db.all<{ doctor: number; start: number; mins: number; why: string }>("select doctor, start, mins, why from blocks where date = ? order by start", on),
  };
}
/** Finds the room, or says in words why the time does not work. */
export function fit(b: Board, w: Wish, ignore?: Id): { room: Id } | { why: string } {
  const sv = b.services.find((s) => s.id === w.service), doc = b.docs.find((d) => d.id === w.doctor), mins = w.mins ?? sv?.mins ?? 0;
  if (!sv) return { why: "Choose a treatment." };
  if (!doc) return { why: "Choose a doctor." };
  if (!sv.active) return { why: `${sv.name} is not offered now.` };
  if (!doc.does.includes(sv.id)) return { why: `${doc.short} does not do ${sv.name}.` };
  if (b.closed.includes(weekday(b.date))) return { why: `The clinic is closed on ${weekday(b.date)}.` };
  if (doc.off.includes(weekday(b.date))) return { why: `${doc.short} is off on ${weekday(b.date)}.` };
  const from = Math.max(doc.start, b.open), to = Math.min(doc.stop, b.close);
  if (w.start < from || w.start + mins > to) return { why: `${doc.short} works ${clock(from)} to ${clock(to)}.` };
  if (b.date < b.now.date || (b.date === b.now.date && w.start < b.now.min - 10)) return { why: "That time has passed." };
  const gone = b.blocks.find((x) => x.doctor === doc.id && overlaps(x.start, x.mins, w.start, mins));
  if (gone) return { why: `${doc.short} is away then (${gone.why.toLowerCase()}).` };
  const hits = b.busy.filter((a) => a.id !== ignore && overlaps(a.start, a.mins, w.start, mins));
  // Names stay private from anyone who may not see that visit.
  const who = (a: Busy) => `${b.docs.some((d) => d.id === a.doctor) ? a.name : "someone"} until ${clock(a.start + a.mins)}`;
  const same = hits.find((a) => a.patient === w.patient);
  if (same) return { why: `${same.name} already has a visit at ${clock(same.start)}.` };
  const doctor = hits.find((a) => a.doctor === doc.id);
  if (doctor) return { why: `${doc.short} is with ${who(doctor)}.` };
  const machine = sv.machine ? hits.find((a) => a.machine === sv.machine) : undefined;
  if (machine) return { why: `The ${b.machines.get(sv.machine ?? 0)} is in use for ${who(machine)}.` };
  const rooms = b.rooms.filter((r) => (doc.tenant ? r.tenant === 1 : r.tenant === 0 && (sv.rooms.length === 0 || sv.rooms.includes(r.id))));
  const room = rooms.find((r) => !hits.some((a) => a.room === r.id));
  if (room) return { room: room.id };
  const taken = hits.find((a) => rooms.some((r) => r.id === a.room));
  return { why: taken ? `The ${rooms.find((r) => r.id === taken.room)?.name.toLowerCase()} has ${who(taken)}.` : "No room is set up for this treatment." };
}
function wish(i: In, c: Ctx): Wish {
  return { patient: int(i, "patient", "Choose a patient."), service: int(i, "service", "Choose a treatment."), doctor: int(i, "doctor", "Choose a doctor."), date: date(i, "date"), start: int(i, "start", "Choose a time."), plan: opt(i, "plan") };
}
/** A tenant doctor sees only the patients of the tenant practice, and the clinic's doctors all others. */
async function match(c: Ctx, p: { name: string; tenant: number | null }, doctor: Id): Promise<void> {
  if (p.tenant !== null && p.tenant !== doctor) no(`${p.name} is a patient of ${await doctorName(c.db, p.tenant)}. Book with ${await doctorName(c.db, p.tenant)}.`);
  if (p.tenant === null && await tenantDoctor(c.db, doctor)) no(`${await doctorName(c.db, doctor)} sees only patients of the tenant practice.`);
}
/** Books a visit, and marks the doctor's plan as booked when the visit comes from one. */
export async function add(c: Ctx, w: Wish, status: string, walkin = 0): Promise<{ say: string; undo: Id; id: Id; send: { patient: Id; appt: Id } }> {
  const p = await patient(c, w.patient);
  if (p.active !== 1) no(`${p.name} is not an active patient.`);
  await match(c, p, w.doctor);
  const f = fit(await board(c, w.date), w);
  if ("why" in f) return no(f.why);
  const sv = await service(c.db, w.service), pack = await cover(c.db, p.id, sv.id, w.date);
  const say = walkin ? `${p.name} is waiting for ${await doctorName(c.db, w.doctor)}` : `${p.name} is booked for ${when(c, w.date, w.start)}`;
  const r = await undoable(c, "appts", null, say, async () => {
    await log(c, "book", `Booked ${p.name}, ${sv.name}, ${when(c, w.date, w.start)}`, p.id);
    const id = await c.db.run("insert into appts (patient, doctor, room, machine, service, date, start, mins, status, walkin, pack, by) values (?,?,?,?,?,?,?,?,?,?,?,?)", p.id, w.doctor, f.room, sv.machine, sv.id, w.date, w.start, sv.mins, status, walkin, pack?.id ?? null, c.me.id);
    // Without a word about a plan, the booking still belongs to the one that is open for this treatment.
    const plan = w.plan ?? await planFor(c.db, p.id, sv.id);
    if (plan) await takePlan(c, plan, p.id, sv.id, id);
    // Nobody needs to call about a visit that was missed or cancelled when the same thing is booked again.
    await c.db.run("delete from follows where patient = ? and kind in ('missed','cancelled') and done is null and ref in (select cast(a.id as text) from appts a where a.patient = ? and a.service = ?)", p.id, p.id, sv.id);
    return id;
  }, p.id);
  return { ...r, send: { patient: p.id, appt: r.id } };
}

// ---------- what the screens read ----------
export interface Card {
  id: number; patient: number; name: string; no: string; flag: boolean; doctor: number; short: string; tone: string; room: number; roomName: string; machine: number | null;
  service: number; what: string; treatment: boolean; date: string; start: number; mins: number; status: string; walkin: boolean; began: number | null; invoice: string | null; due: number; mine: boolean;
  next: { word: string; ask: "consent" | "finish" | "session" | null } | null; hold: string | null; logged: boolean;
  /** Why it was cancelled, what reception heard from a late patient, and the other time the patient asked for. */
  why: string; coming: string; wants: string;
  /** The patient did not agree to the treatment. The person still stops at the desk. */
  refused: boolean;
  /** The desk is done and the patient has gone home. */
  away: boolean;
  /** Minutes after the booked start while nobody has checked in. */
  lateMins: number;
  /** The session is written down and the doctor can finish. */
  ready: boolean;
  /** Minute of the day when the doctor is probably free for this patient. Only today. */
  expected: number | null; plan: Slip | null;
}
type Joined = ARow & { name: string; no: string; tenant: number | null; allergies: string; short: string; tone: string; roomName: string; what: string; treatment: number; logged: number; due: number; refused: number; planned: number | null };
const DUE = "(select coalesce(sum(l.qty * l.paise - l.discount), 0) from lines l where l.invoice = i.id) - i.credit - (select coalesce(sum(y.paise), 0) from payments y where y.invoice = i.id)";
const CARD = `select a.*, p.name, p.no, p.tenant, p.allergies, d.short, d.tone, r.name as roomName, s.name as what, s.treatment, exists (select 1 from treatments t where t.appt = a.id) as logged,
  exists (select 1 from asks q where q.appt = a.id and q.kind = 'refused') as refused, (select max(n.id) from nexts n where n.patient = a.patient and n.appt = a.id and n.status = 'open') as planned,
  coalesce((select ${DUE} from invoices i where i.id = a.invoice and i.cancelled is null), 0) as due
  from appts a join patients p on p.id = a.patient join doctors d on d.id = a.doctor join rooms r on r.id = a.room join services s on s.id = a.service`;
export async function cards(c: Ctx, where: string, ...p: (string | number)[]): Promise<Card[]> {
  const rows = await c.db.all<Joined>(`${CARD} where ${visitSql(c)} and ${where} order by a.date, a.start, a.id`, ...p);
  // Everyone who is here or still comes today, and when the doctors are not free. Only today has a waiting line.
  const here = rows.some((r) => r.date === c.now.date) ? await c.db.all<Here>("select a.id, a.doctor, a.room, a.start, a.mins, a.began, a.status, p.name from appts a join patients p on p.id = a.patient where a.date = ? and a.status in ('booked','confirmed','arrived','inroom') order by a.start, a.id", c.now.date) : [];
  const gone = here.length ? [...await c.db.all<Gap>("select doctor, start, mins from blocks where date = ? order by start, id", c.now.date), ...await c.db.all<Gap>("select id as doctor, 0 as start, start as mins from doctors")] : [];
  const inside = here.filter((x) => x.status === "inroom"), late = await lates(c.db, c.now.date), own = can(c, "clinical");
  return await Promise.all(rows.map(async (a) => {
    const other = a.status === "arrived" ? inside.find((x) => x.room === a.room || x.doctor === a.doctor) : undefined;
    const sees = can(c, "desk") || (own && await treats(c, a)), soon = a.date === c.now.date && (a.status === "booked" || a.status === "confirmed");
    return {
      id: a.id, patient: a.patient, name: a.name, no: a.no, flag: await seesAllergies(c, a) && a.allergies !== "[]", doctor: a.doctor, short: a.short, tone: a.tone, room: a.room, roomName: a.roomName, machine: a.machine,
      service: a.service, what: a.what, treatment: a.treatment === 1, date: a.date, start: a.start, mins: a.mins, status: a.status, walkin: a.walkin === 1, began: a.began, invoice: can(c, "money") ? a.invoice : null, due: can(c, "money") ? a.due : 0,
      mine: a.doctor === c.me.id, next: await next(c, a), logged: a.logged === 1,
      hold: other ? (other.room === a.room ? `${other.name} is in the ${a.roomName.toLowerCase()}` : `${a.short} is with ${other.name}`) : null,
      why: await reads(c, a) || a.why === "" ? a.why : a.refused === 1 ? "Did not agree to the treatment" : own ? "" : a.why, coming: a.coming, wants: a.wants, refused: a.refused === 1, away: a.away !== null, lateMins: soon ? Math.max(0, c.now.min - a.start) : 0, ready: a.status === "inroom" && a.treatment === 1 && a.logged === 1,
      expected: soon || (a.date === c.now.date && a.status === "arrived") ? expect(a, here, gone, late.get(a.doctor) ?? 0, c.now.min) : null, plan: a.planned !== null && sees ? await slip(c.db, a.planned) : null,
    };
  }));
}
interface Gap { doctor: number; start: number; mins: number }
interface Here { id: number; doctor: number; room: number; start: number; mins: number; began: number | null; status: string; name: string }
export const lates = async (db: Db, on: string): Promise<Map<number, number>> => new Map((await db.all<{ doctor: number; mins: number }>("select doctor, mins from lates where date = ?", on)).map((x) => [x.doctor, x.mins]));
/** When the doctor gets to this person. First comes the visit that runs now, then everyone who waits with an earlier time. Breaks, leave and people who are booked before this one stay free. A doctor who is late sees each person that much later. */
function expect(a: Joined, here: Here[], gone: Gap[], late: number, now: number): number {
  const before = (x: Here) => x.id !== a.id && x.doctor === a.doctor && (x.start < a.start || (x.start === a.start && x.id < a.id));
  // Someone who should be here already and is not, does not hold up the others.
  const busy = [...gone.filter((x) => x.doctor === a.doctor), ...here.filter((x) => before(x) && x.start >= now && (x.status === "booked" || x.status === "confirmed")).map((x) => ({ ...x, start: x.start + late }))];
  const free = (from: number, mins: number): number => { let t = from; for (let x = busy.find((b) => overlaps(b.start, b.mins, t, mins)); x; x = busy.find((b) => overlaps(b.start, b.mins, t, mins))) t = x.start + x.mins; return t; };
  const ends = (x: Here): number => Math.max(now, (x.began ?? now) + x.mins), at = (x: { start: number }, t: number) => (late ? Math.max(t, x.start + late) : t);
  let t = Math.max(now, ...here.filter((x) => x.status === "inroom" && x.doctor === a.doctor).map(ends));
  for (const x of here) if (x.status === "arrived" && before(x)) t = free(at(x, t), x.mins) + x.mins;
  t = Math.max(t, ...here.filter((x) => x.status === "inroom" && x.room === a.room && x.id !== a.id).map(ends));
  return free(a.status === "arrived" ? at(a, t) : Math.max(t, a.start + late), a.mins);
}
export const consented = async (db: Db, patientId: Id, serviceId: Id): Promise<boolean> =>
  await db.get("select 1 from consents where patient = ? and kind = 'treatment' and service = ? and withdrawn is null", patientId, serviceId) !== undefined;
/** The only sensible next step for this person. "ask" opens a short form first. */
async function next(c: Ctx, a: Joined): Promise<Card["next"]> {
  // The doctor can still finish what was left open on an earlier day.
  if (a.date !== c.now.date) return a.date < c.now.date && a.status === "inroom" && await treats(c, a) ? { word: "Finish", ask: "finish" } : null;
  if ((a.status === "booked" || a.status === "confirmed") && can(c, "book")) return { word: "Check in", ask: null };
  const mine = await treats(c, a), helps = c.me.role === "staff" && a.treatment === 1;
  if (a.status === "arrived" && (mine || helps)) return a.treatment === 1 && !await consented(c.db, a.patient, a.service) ? (mine ? { word: "Get consent", ask: "consent" } : null) : { word: "Start", ask: null };
  if (a.status === "inroom") return mine ? { word: "Finish", ask: "finish" } : helps ? { word: a.logged ? "Change record" : "Log session", ask: "session" } : null;
  return null;
}

export const diaryGets = {
  day: door("diary", async (c, i) => {
    const on = isDate(i["date"]) ? i["date"] : c.now.date;
    const docs = await doctorsFor(c), late = await lates(c.db, on);
    // A room can be in use by someone whom this person does not see. Then the screen says so, without a name.
    const busy = on === c.now.date ? (await c.db.all<{ room: number }>(`select distinct a.room from appts a join rooms r on r.id = a.room where a.date = ? and a.status = 'inroom' and not (${visitSql(c)}) and ${c.me.role === "tenant" ? "r.tenant = 1" : "r.tenant = 0"} order by a.room`, on)).map((x) => x.room) : [];
    return { busy, date: on, visits: await cards(c, "a.date = ?", on), away: Object.fromEntries(await Promise.all(docs.map(async (d) => [d.id, await away(c.db, d, on)] as const))), late: Object.fromEntries(docs.flatMap((d) => (late.get(d.id) ? [[d.id, late.get(d.id) ?? 0] as const] : []))) as Record<number, number> };
  }),
  week: door("diary", async (c, i) => {
    const by = i["by"] === "room" ? "room" : i["by"] === "machine" ? "machine" : "doctor", id = int(i, "id", "Choose whose week to show."), from = date(i, "from"), closed = (await settings(c.db)).closed;
    const days = Array.from({ length: 7 }, (_, k) => addDays(from, k)).filter((d) => !closed.includes(weekday(d)));
    const doc = by === "doctor" ? (await doctorsFor(c)).find((d) => d.id === id) : undefined;
    return { days: await Promise.all(days.map(async (d) => ({ date: d, away: doc ? await away(c.db, doc, d) : [] }))), visits: await cards(c, `a.${by} = ? and a.date between ? and ? and a.status <> 'cancelled'`, id, from, addDays(from, 6)) };
  }),
  /** Only times when the doctor, a room and the machine are all free. */
  slots: door("book", async (c, i) => {
    const on = date(i, "date"), sv = await service(c.db, int(i, "service", "Choose a treatment.")), p = opt(i, "patient"), ignore = opt(i, "ignore") ?? undefined, b = await board(c, on);
    const who = p === null ? null : await patient(c, p), only = opt(i, "doctor");
    return b.docs.filter((d) => d.does.includes(sv.id) && (!only || d.id === only) && (!who || (d.tenant ? who.tenant === d.id : who.tenant === null))).map((d) => {
      const times: number[] = [];
      for (let t = b.open; t < b.close; t += 15) if ("room" in fit(b, { patient: p ?? 0, service: sv.id, doctor: d.id, date: on, start: t }, ignore)) times.push(t);
      return { id: d.id, short: d.short, tone: d.tone, times };
    });
  }),
  /** Booked visits that lie in a time when the doctor is away. Each needs a new time. */
  blocked: door("book", async (c, i) => {
    const d = (await doctorsFor(c)).find((x) => x.id === int(i, "doctor", "Choose a doctor.")) ?? no("Choose a doctor.");
    return await cards(c, "a.doctor = ? and a.date >= ? and a.status in ('booked','confirmed','arrived') and exists (select 1 from blocks b where b.doctor = a.doctor and b.date = a.date and a.start < b.start + b.mins and a.start + a.mins > b.start)", d.id, c.now.date);
  }),
  /** Visits that nobody finished: all of earlier days, and today's once the clinic has closed. For the desk also the finished ones of earlier days that nobody sent home. */
  unfinished: door("book", async (c) => await cards(c, "((a.date <= ? and a.status in ('booked','confirmed','arrived','inroom')) or (a.date < ? and a.status = 'done' and a.away is null and ? = 1))", c.now.min >= (await settings(c.db)).close ? c.now.date : addDays(c.now.date, -1), c.now.date, can(c, "desk") ? 1 : 0)),
  clash: door("book", async (c, i) => { const w = wish(i, c); await patient(c, w.patient); const f = fit(await board(c, w.date), w, opt(i, "ignore") ?? undefined); return { why: "why" in f ? f.why : null }; }),
};

async function moving(c: Ctx, id: Id): Promise<ARow> {
  const a = await visit(c, id);
  return OPEN.includes(a.status) ? a : no("Only a visit that has not started can change.");
}
export const diaryActs = {
  "visit.book": door("book", async (c, i) => await add(c, wish(i, c), "booked")),
  /** Someone who came without a booking: the first free moment from now with a doctor who does this. */
  "visit.walkin": door("book", async (c, i) => {
    const p = int(i, "patient", "Choose a patient."), sv = int(i, "service", "Choose a treatment."), only = opt(i, "doctor"), who = await patient(c, p);
    const b = await board(c, c.now.date), docs = b.docs.filter((d) => d.does.includes(sv) && (!only || d.id === only) && (d.tenant ? who.tenant === d.id : who.tenant === null));
    const best = docs.flatMap((d) => { for (let t = Math.ceil(c.now.min / 5) * 5; t < b.close; t += 5) if ("room" in fit(b, { patient: p, service: sv, doctor: d.id, date: c.now.date, start: t })) return [{ d: d.id, t }]; return []; }).sort((a, b) => a.t - b.t)[0];
    if (!best) return no("Nobody is free for this today. Book another day.");
    const r = await add(c, { patient: p, service: sv, doctor: best.d, date: c.now.date, start: best.t, plan: opt(i, "plan") }, "arrived", 1);
    // The same time that the card shows.
    const at = (await cards(c, "a.id = ?", r.id))[0]?.expected ?? best.t;
    return { ...r, say: `${r.say}. ${at <= c.now.min ? "Can be seen now" : `Free at about ${clock(at)}`}` };
  }),
  "visit.move": door("book", async (c, i) => {
    const a = await moving(c, int(i, "id")), p = await patient(c, a.patient), doctor = opt(i, "doctor") ?? a.doctor;
    const to = { date: date(i, "date"), start: int(i, "start", "Choose a time.") };
    await match(c, p, doctor);
    const f = fit(await board(c, to.date), { patient: a.patient, service: a.service, doctor, ...to }, a.id);
    if ("why" in f) return no(f.why);
    // Someone who was waiting is not waiting for the new time.
    const r = await undoable(c, "appts", a.id, `${p.name} moved to ${when(c, to.date, to.start)}`, async () => {
      await c.db.run("update appts set date = ?, start = ?, doctor = ?, room = ?, status = 'booked', coming = '' where id = ?", to.date, to.start, doctor, f.room, a.id);
      await settle(c.db, a.id);
      await log(c, "move", `Moved ${p.name} to ${when(c, to.date, to.start)}`, p.id);
    });
    return { ...r, send: { patient: p.id, appt: a.id } };
  }),
  "visit.confirm": door("book", async (c, i) => {
    const a = await visit(c, int(i, "id")), p = await patient(c, a.patient);
    if (a.status !== "booked") no("Only a booked visit can be confirmed.");
    return await undoable(c, "appts", a.id, `${p.name} has confirmed`, async () => { await c.db.run("update appts set status = 'confirmed' where id = ?", a.id); await settle(c.db, a.id); await log(c, "confirm", `${p.name} confirmed the visit`, p.id); });
  }),
  "visit.arrive": door("book", async (c, i) => {
    const a = await visit(c, int(i, "id")), p = await patient(c, a.patient);
    if (a.date !== c.now.date) no("Only a visit of today can check in.");
    if (a.status !== "booked" && a.status !== "confirmed") no(`This visit is ${STATUS[a.status]?.toLowerCase()} already.`);
    return await undoable(c, "appts", a.id, `${p.name} is checked in`, async () => { await c.db.run("update appts set status = 'arrived', coming = '' where id = ?", a.id); await settle(c.db, a.id); await log(c, "arrive", `Checked in ${p.name}`, p.id); });
  }),
  "visit.start": door("diary", async (c, i) => await start(c, int(i, "id"))),
  "visit.close": door("book", async (c, i) => {
    const as = i["as"] === "noshow" ? "noshow" : "cancelled", a = await moving(c, int(i, "id")), p = await patient(c, a.patient);
    if (as === "noshow" && a.status === "arrived") no("This person is here. Cancel the visit if they leave.");
    if (as === "noshow" && (a.date > c.now.date || (a.date === c.now.date && a.start > c.now.min))) no("The visit is not due yet.");
    const why = str(i, "why", 120) || (as === "noshow" ? "" : a.wants ? "The patient asked for another time" : no("Write in a few words why the visit is cancelled."));
    await quiet(c, why, p.id);
    return await undoable(c, "appts", a.id, as === "noshow" ? `${p.name} marked as a no-show` : `${p.name}'s visit is cancelled`, async () => {
      await c.db.run("update appts set status = ?, why = ?, coming = '' where id = ?", as, why, a.id);
      await settle(c.db, a.id);
      if (as === "cancelled") await freePlan(c.db, c.now.date, a.id);
      if (as === "noshow") await call(c.db, p.id, "missed", `Did not come on ${dmy(a.date)}. Offer a new time`, await openDay(c.db, c.now.date), String(a.id));
      await log(c, as, `${STATUS[as]}: ${p.name}, ${when(c, a.date, a.start)}${why ? ` (${why})` : ""}`, p.id);
    });
  }),
  "block.add": door("book", async (c, i) => {
    const d = (await doctorsFor(c)).find((x) => x.id === int(i, "doctor", "Choose a doctor.")) ?? no("Choose a doctor.");
    if (c.me.role !== "owner" && c.me.role !== "reception" && d.id !== c.me.id) no("You can block only your own time.", 403);
    const from = date(i, "date"), to = isDate(i["to"]) && i["to"] > from ? i["to"] : from, all = yes(i, "all"), s = await settings(c.db);
    const start = all ? s.open : int(i, "start", "Choose a start time."), mins = all ? s.close - s.open : int(i, "mins", "Choose how long."), why = need(i, "why", "Write a reason, for example Leave.", 2);
    if (mins < 5 || start + mins > 1440) no("Choose how long.");
    if (Number(new Date(to)) - Number(new Date(from)) > 60 * 86_400_000) no("Block at most 60 days at once.");
    for (let on = from; on <= to; on = addDays(on, 1)) {
      if (d.off.includes(weekday(on))) continue;
      await c.db.run("insert into blocks (doctor, date, start, mins, why) values (?,?,?,?,?)", d.id, on, start, mins, why);
    }
    await log(c, "block", `Blocked ${d.short}, ${dmy(from)}${to > from ? ` to ${dmy(to)}` : ""}: ${why}`);
    const move = await cards(c, "a.doctor = ? and a.date between ? and ? and a.start < ? and a.start + a.mins > ? and a.status in ('booked','confirmed','arrived')", d.id, from, to, start + mins, start), hit = move.length;
    return { say: hit ? `Blocked. ${hit} booked ${hit === 1 ? "visit needs" : "visits need"} a new time` : `${d.short} is blocked then`, move };
  }),
  "block.drop": door("book", async (c, i) => {
    const b = await c.db.get<{ doctor: number; date: string; why: string }>("select * from blocks where id = ?", int(i, "id")) ?? no("That block was not found.", 404);
    if (!(await doctorsFor(c)).some((d) => d.id === b.doctor) || (c.me.role !== "owner" && c.me.role !== "reception" && b.doctor !== c.me.id)) no("You can change only your own time.", 403);
    await c.db.run("delete from blocks where id = ?", int(i, "id"));
    await log(c, "block", `Opened ${await doctorName(c.db, b.doctor)} on ${dmy(b.date)}: ${b.why}`);
    return { say: "That time is open again" };
  }),
  /** What a late patient said on the phone. Empty clears it. */
  "visit.coming": door("book", async (c, i) => {
    const a = await visit(c, int(i, "id")), p = await patient(c, a.patient), say = str(i, "say", 60);
    if (a.date !== c.now.date || (a.status !== "booked" && a.status !== "confirmed")) no("Only someone who is still expected today can be coming.");
    await quiet(c, say, p.id);
    return await undoable(c, "appts", a.id, say ? `${p.name}: ${say}` : `Cleared the word about ${p.name}`, async () => { await c.db.run("update appts set coming = ? where id = ?", say, a.id); await log(c, "coming", say ? `${p.name}: ${say}` : `Cleared the word about ${p.name}`, p.id); });
  }),
  undo: door(null, async (c, i) => await takeBack(c, int(i, "id"))),
};

async function start(c: Ctx, id: Id) {
  const a = await visit(c, id), sv = await service(c.db, a.service), p = await c.db.get<{ id: number; name: string; tenant: number | null }>("select * from patients where id = ?", a.patient) ?? no("That visit was not found.");
  if (a.date !== c.now.date) no("Only a visit of today can start.");
  if (!await treats(c, a) && !(c.me.role === "staff" && sv.treatment)) no(`Only ${await doctorName(c.db, a.doctor)} can start this visit.`, 403);
  if (a.status !== "arrived") no(a.status === "inroom" ? "This visit has started already." : "Check the person in first.");
  const other = await c.db.get<{ name: string; room: number }>("select p.name, a.room from appts a join patients p on p.id = a.patient where a.date = ? and a.status = 'inroom' and (a.room = ? or a.doctor = ?)", a.date, a.room, a.doctor);
  if (other) no(`Finish ${other.name} first. ${other.room === a.room ? "The room is in use." : `${await doctorName(c.db, a.doctor)} is still busy.`}`);
  if (sv.treatment && !await consented(c.db, a.patient, a.service)) no(`${p.name} has not signed the consent for ${sv.name}.`);
  return await undoable(c, "appts", a.id, `${p.name} is in the room`, async () => { await c.db.run("update appts set status = 'inroom', began = ? where id = ?", c.now.min, a.id); await log(c, "start", `Started ${p.name}, ${sv.name}`, p.id); });
}
export { doctors, writes };
