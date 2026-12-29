import { type Ctx, doctorName, doctors, door, log, patient, record, settings, signature, tenantDoctor, treats, undoable, visit } from "./access";
import { endYes, quiet, raise } from "./asks";
import { bills } from "./bills";
import { add, cards, service } from "./diary";
import { addDays, type Db, type Id, inr, int, isDate, list, need, no, plural, str, strs, weekday, yes } from "./kit";
import { become, lead, type RxLine } from "./people";
import { items } from "./stock";
import { years } from "./visits";

// What carries a visit from one person to the next: calls, the doctor's plan, the desk, lateness and the evening list.

export type CallKind = "care" | "book" | "missed" | "move" | "cancelled" | "locked" | "due" | "pack" | "member" | "reaction" | "rx" | "own";
/** Puts one call on reception's list. The same kind for the same thing is there only once. */
export async function call(db: Db, patient: Id, kind: CallKind, why: string, date: string, ref = ""): Promise<Id> {
  await db.run("delete from follows where patient = ? and kind = ? and ref = ? and done is null and kind <> 'care' and kind <> 'own'", patient, kind, ref);
  return await db.run("insert into follows (patient, why, date, kind, ref) values (?,?,?,?,?)", patient, why, date, kind, ref);
}
/** Several unpaid bills of one patient are one call: only the oldest shows. */
export const ONE_DUE = "not (f.kind = 'due' and exists (select 1 from follows g where g.patient = f.patient and g.kind = 'due' and g.done is null and g.id < f.id))";
/** Takes a call off the list when its reason is gone, for example a bill that was paid. */
export const uncall = async (db: Db, kind: CallKind, ref: string): Promise<void> => { await db.run("delete from follows where kind = ? and ref = ? and done is null", kind, ref); };
/** The next day after this one on which the clinic is open. */
export async function openDay(db: Db, after: string): Promise<string> {
  const { closed } = await settings(db);
  let d = addDays(after, 1);
  for (let k = 0; k < 7 && closed.includes(weekday(d)); k++) d = addDays(d, 1);
  return d;
}
/** The patient's wish for another time is dealt with: the visit was moved, confirmed, cancelled or has begun. */
export async function settle(db: Db, appt: Id): Promise<void> { await db.run("update appts set wants = '' where id = ? and wants <> ''", appt); await uncall(db, "move", String(appt)); }

// ---------- what the doctor wants next ----------
export interface NewPlan { patient: Id; appt: Id | null; service: Id; sessions: number; date: string | null; today: boolean }
/** The plan as the desk reads it. It never holds notes. `doctor` is who should do it: the doctor of the visit, or for a treatment that this doctor does not do, one who does. */
export interface Slip { id: Id; what: string; service: Id; doctor: Id; sessions: number; date: string | null; today: boolean }
export async function slip(db: Db, id: Id): Promise<Slip | null> {
  const n = await db.get<{ id: number; what: string; service: number; sessions: number; date: string | null; today: number; of: number }>("select n.id, s.name as what, n.service, n.sessions, n.date, n.today, coalesce(a.doctor, n.by) as of from nexts n join services s on s.id = n.service left join appts a on a.id = n.appt where n.id = ? and n.status = 'open'", id);
  if (!n) return null;
  const { of, today, ...x } = n, all = await doctors(db), able = all.filter((d) => d.does.includes(n.service) && d.tenant === (all.find((o) => o.id === of)?.tenant ?? false));
  return { ...x, doctor: (able.find((d) => d.id === of) ?? able[0])?.id ?? of, today: today === 1 };
}
export async function dropPlan(db: Db, id: Id): Promise<void> { await db.run("update nexts set status = 'dropped' where id = ?", id); await uncall(db, "book", String(id)); }
/** When reception calls about a next visit: two days before, or on the next open day. */
const ringOn = async (db: Db, today: string, date: string | null): Promise<string> => { const early = date ? addDays(date, -2) : ""; return early > today ? early : await openDay(db, today); };
/** Writes the plan of one visit, and the call that keeps it from being forgotten until it is booked. An older open one of the same visit or for the same treatment makes way. */
async function plan(c: Ctx, n: NewPlan, why = ""): Promise<Id> {
  for (const o of await c.db.all<{ id: number }>("select id from nexts where patient = ? and (appt is not distinct from ? or service = ?) and status = 'open'", n.patient, n.appt, n.service)) await dropPlan(c.db, o.id);
  const id = await c.db.run("insert into nexts (patient, appt, service, sessions, date, today, by, made) values (?,?,?,?,?,?,?,?)", n.patient, n.appt, n.service, n.sessions, n.date, n.today ? 1 : 0, c.me.id, c.now.at);
  await call(c.db, n.patient, "book", why || `Book ${(await service(c.db, n.service)).name}`, await ringOn(c.db, c.now.date, n.today ? null : n.date), String(id));
  return id;
}
/** What follows a session or a prescription becomes the plan of that visit: the date that the doctor wrote, or the sessions that are left. An open plan for the same treatment gets the new date. If the doctor planned something else, that stays and reception gets a call instead. */
export async function followUp(c: Ctx, n: NewPlan, why: string, ref: string, again: boolean): Promise<void> {
  const had = n.appt ? await c.db.get<{ id: number; service: number; status: string }>("select id, service, status from nexts where patient = ? and appt = ? and status <> 'dropped' order by id desc", n.patient, n.appt) : undefined;
  if (had && had.service !== n.service) { await call(c.db, n.patient, "book", why, await ringOn(c.db, c.now.date, n.date), ref); return; }
  if (had?.status === "booked" && !again) return;
  // The same treatment may also wait from an earlier visit. It is one plan, and it belongs to the newest visit now.
  const open = had?.status === "open" ? had : await c.db.get<{ id: number }>("select id from nexts where patient = ? and service = ? and status = 'open' order by id desc", n.patient, n.service);
  if (!open) { await plan(c, n, why); return; }
  if (n.date) { await c.db.run("update nexts set date = ?, today = 0, appt = coalesce(?, appt) where id = ?", n.date, n.appt, open.id); await call(c.db, n.patient, "book", why, await ringOn(c.db, c.now.date, n.date), String(open.id)); }
}
/** The visit that was booked from a plan is off: the plan is open again and reception gets a call. Says whether there was a plan. */
export async function freePlan(db: Db, today: string, appt: Id, why = "", on = ""): Promise<boolean> {
  const all = await db.all<{ id: number; patient: number; name: string }>("select n.id, n.patient, s.name from nexts n join services s on s.id = n.service where n.booked = ? and n.status = 'booked' order by n.id", appt);
  for (const n of all) {
    await db.run("update nexts set status = 'open', booked = null where id = ?", n.id);
    await call(db, n.patient, "book", why || `Book ${n.name}`, on || await openDay(db, today), String(n.id));
  }
  return all.length > 0;
}
/** The plan that a new booking of this treatment belongs to: the newest open one, or one whose visit was missed. */
export async function planFor(db: Db, patient: Id, sv: Id): Promise<Id | null> {
  const n = await db.get<{ id: number; status: string }>("select id, status from nexts where patient = ? and service = ? and (status = 'open' or (status = 'booked' and booked in (select id from appts where status = 'noshow'))) order by id desc", patient, sv);
  if (n?.status === "booked") await db.run("update nexts set status = 'open', booked = null where id = ?", n.id);
  return n?.id ?? null;
}
/** Marks a plan as booked, and takes its call away. */
export async function takePlan(c: Ctx, id: Id, patient: Id, sv: Id, appt: Id): Promise<void> {
  const n = await slip(c.db, id);
  if (!n || !await c.db.get("select 1 from nexts where id = ? and patient = ?", id, patient)) return no("That plan is not open any more. Look again.");
  if (n.service !== sv) no(`The doctor planned ${n.what}.`);
  await c.db.run("update nexts set status = 'booked', booked = ? where id = ?", appt, id);
  await uncall(c.db, "book", String(id));
}

const refusedAt = async (db: Db, appt: Id): Promise<boolean> => await db.get("select 1 from asks where appt = ? and kind = 'refused'", appt) !== undefined;
export const flowGets = {
  /** What reception does with a patient who comes out of the room: print, sell, take the money, book. No notes, no diagnosis, no allergies. */
  desk: door("desk", async (c, i) => {
    const a = await visit(c, int(i, "appt")), card = (await cards(c, "a.id = ?", a.id))[0] ?? no("That visit was not found.", 404), p = await patient(c, a.patient), tenant = p.tenant !== null || await tenantDoctor(c.db, a.doctor);
    const rx = tenant ? [] : await c.db.all<{ id: number; at: string; doctor: string; version: number; lines: string }>("select x.id, x.at, d.short as doctor, x.version, x.lines from rx x join doctors d on d.id = x.doctor where x.patient = ? and x.replaced is null and substr(x.at, 1, 10) = ? order by x.id", p.id, a.date);
    const wanted = new Map(rx.flatMap((x) => list<RxLine>(x.lines).flatMap((l) => (l.item ? [[l.item, x.at] as const] : [])))), sell: { item: Id; name: string; paise: number; usable: number; medicine: boolean }[] = [];
    if (wanted.size) for (const x of await items(c, "active = 1 and kind <> 'Consumable'")) {
      const since = wanted.get(x.id);
      if (since && x.usable > 0 && !await c.db.get("select 1 from lines l join invoices v on v.id = l.invoice where l.kind = 'product' and l.ref = ? and v.patient = ? and v.cancelled is null and v.at >= ?", x.id, p.id, since)) sell.push({ item: x.id, name: x.name, paise: x.paise, usable: x.usable, medicine: x.kind === "Medicine" });
    }
    return { rx: rx.map(({ lines: _, ...x }) => x), sell, invoice: card.invoice, due: card.due, plan: card.plan, refused: await refusedAt(c.db, a.id), tenant, phone: p.mobile };
  }),
  /** The finished prescription for the printer. What only the doctor needs stays out. */
  "desk.rx": door("desk", async (c, i) => {
    const x = await c.db.get<{ id: number; patient: number; doctor: number; at: string; lines: string; advice: string; follow: string | null; version: number; replaced: number | null }>("select id, patient, doctor, at, lines, advice, follow, version, replaced from rx where id = ?", int(i, "id")) ?? no("That prescription was not found.", 404);
    const p = await patient(c, x.patient), s = await settings(c.db);
    if (p.tenant !== null || await tenantDoctor(c.db, x.doctor)) no("That prescription was not found.", 404);
    if (x.replaced) no("There is a newer version of this prescription. Print that one.");
    return { id: x.id, clinic: { name: s.clinic, address: s.address, phone: s.phone }, signed: await signature(c.db, x.doctor), name: p.name, no: p.no, age: years(p, c.now.date), gender: p["gender"] as string, date: x.at.slice(0, 10), lines: list<RxLine>(x.lines).map(({ type, name, potency, form, dose, often, days }) => ({ type, name, potency, form, dose, often, days })), advice: x.advice, follow: x.follow, version: x.version };
  }),
};

export const flowActs = {
  "visit.away": door("desk", async (c, i) => {
    const a = await visit(c, int(i, "id")), p = await patient(c, a.patient);
    if (a.status !== "done" && !(a.status === "cancelled" && await refusedAt(c.db, a.id))) no("The visit is not finished yet.");
    if (a.away) no(`${p.name} has gone home already.`);
    const due = (await bills(c, "patient = ? and due > 0 and date >= ?", p.id, a.date)).reduce((t, b) => t + b.due, 0);
    return await undoable(c, "appts", a.id, `${p.name} can go home${due > 0 ? `. ${inr(due)} is still open` : ""}`, async () => { await c.db.run("update appts set away = ? where id = ?", c.now.at, a.id);
      // The plan has its call since it was written. If somebody ended that call and booked nothing, it comes back.
      const n = await c.db.get<{ id: number; name: string; date: string | null }>("select n.id, s.name, n.date from nexts n join services s on s.id = n.service where n.appt = ? and n.status = 'open' order by n.id desc", a.id);
      if (n && !await c.db.get("select 1 from follows where kind = 'book' and ref = ? and done is null", String(n.id))) await call(c.db, p.id, "book", `Book ${n.name}`, await ringOn(c.db, c.now.date, n.date), String(n.id));
      await log(c, "away", `${p.name} went home${due > 0 ? `, ${inr(due)} open` : ""}`, p.id); });
  }),
  // ---------- the doctor ----------
  "plan.set": door("clinical", async (c, i) => {
    const a = await visit(c, int(i, "appt")), p = await patient(c, a.patient);
    if (!await treats(c, a)) no(`Only ${await doctorName(c.db, a.doctor)} can plan the next visit.`, 403);
    if (!["arrived", "inroom", "done"].includes(a.status)) no("Plan the next visit once the patient is here.");
    const sv = await service(c.db, int(i, "service", "Choose a treatment.")), sessions = int(i, "sessions", "Choose how many sessions."), today = yes(i, "today"), on = isDate(i["date"]) ? i["date"] : null, tenant = await tenantDoctor(c.db, a.doctor);
    if (!sv.active || !(await doctors(c.db)).some((d) => (tenant ? d.id === a.doctor : !d.tenant) && d.does.includes(sv.id))) no(`Nobody here does ${sv.name} now.`);
    if (sessions < 1 || sessions > 50) no("Choose between 1 and 50 sessions.");
    if (on && on < c.now.date) no("Choose a day that is still to come.");
    // The printed prescription still says when to come back. A treatment does not replace that visit, so it stays as a call. A new plan for the check itself does.
    const x = await c.db.get<{ id: number; root: number | null; follow: string }>("select id, root, follow from rx where appt = ? and replaced is null and follow > ? order by id desc", a.id, c.now.date), check = x && await c.db.get("select 1 from nexts n join services s on s.id = n.service where n.appt = ? and n.status = 'open' and s.treatment = 0", a.id);
    const id = await plan(c, { patient: p.id, appt: a.id, service: sv.id, sessions, date: today ? c.now.date : on, today });
    if (x && !sv.treatment) await uncall(c.db, "book", `rx-${x.root ?? x.id}`);
    else if (x && check) await call(c.db, p.id, "book", "Follow-up visit is due. Book it", await ringOn(c.db, c.now.date, x.follow), `rx-${x.root ?? x.id}`);
    await log(c, "plan", `Planned ${plural(sessions, "session")} of ${sv.name} for ${p.name}`, p.id);
    return { say: `Reception books ${sv.name}`, id };
  }),
  "plan.drop": door("follow", async (c, i) => {
    const n = await c.db.get<{ id: number; patient: number; appt: number | null; by: number }>("select id, patient, appt, by from nexts where id = ? and status = 'open'", int(i, "id")) ?? no("That plan is not open any more.", 404), p = await patient(c, n.patient);
    if (c.me.role !== "reception" && n.by !== c.me.id && !(n.appt ? await treats(c, await visit(c, n.appt)) : c.me.role === "owner" && p.tenant === null)) no("Only the doctor of that visit can change the plan.", 403);
    await dropPlan(c.db, n.id);
    await log(c, "plan", `Dropped the plan for ${p.name}`, p.id);
    return { say: "The plan is gone" };
  }),
  /** The questions of a first visit. An empty list means that the patient has no allergy. */
  "patient.asked": door("clinical", async (c, i) => {
    const p = await record(c, int(i, "id"));
    if (!Array.isArray(i["allergies"])) no("Choose the allergies, or none.");
    const a = strs(i, "allergies"), other = JSON.stringify([...a].sort()) !== JSON.stringify(list<string>(p.allergies).sort());
    await c.db.run("update patients set allergies = ?, history = ?, asked = ?, asked_by = ? where id = ?", JSON.stringify(a), typeof i["history"] === "string" ? str(i, "history", 4000) : (p["history"] as string), c.now.at, c.me.id, p.id);
    if (other) await endYes(c.db, p.id);
    await log(c, "asked", `Asked ${p.name} about allergies and history${other ? ", allergies changed" : ""}`, p.id);
    return { say: a.length ? `Saved for ${p.name}: ${plural(a.length, "allergy", "allergies")}` : `Saved for ${p.name}: no allergies` };
  }),
  /** Reception printed a prescription. The paper leaves the clinic, so the record says who printed it. */
  "desk.printed": door("desk", async (c, i) => {
    const x = await c.db.get<{ patient: number; doctor: number }>("select patient, doctor from rx where id = ?", int(i, "id")) ?? no("That prescription was not found.", 404), p = await patient(c, x.patient);
    if (p.tenant !== null || await tenantDoctor(c.db, x.doctor)) no("That prescription was not found.", 404);
    await log(c, "print", `Printed a prescription of ${p.name}`, p.id);
    return { say: "" };
  }),
  /** The patient does not agree, before the treatment or in the room. Reception hears the name and the treatment, and the reason stays in the record. */
  "consent.refuse": door("clinical", async (c, i) => {
    const a = await visit(c, int(i, "appt")), p = await patient(c, a.patient), sv = await service(c.db, a.service);
    if (!await treats(c, a)) no(`Only ${await doctorName(c.db, a.doctor)} can write this down.`, 403);
    if (!sv.treatment) no("This visit needs no signed form.");
    if (a.status !== "arrived" && a.status !== "inroom") no("This is for someone who is here for the treatment.");
    if (await c.db.get("select 1 from treatments where appt = ?", a.id)) no("The session is written down already. Finish the visit.");
    const why = need(i, "why", "Write the reason in a few words.", 3).slice(0, 200);
    return await undoable(c, "appts", a.id, `${p.name} does not have ${sv.name} today. Reception knows`, async () => {
      await c.db.run("update appts set status = 'cancelled', why = ?, coming = '' where id = ?", why, a.id); await settle(c.db, a.id);
      await raise(c.db, c.now, { kind: "refused", by: c.me.id, role: "reception", say: `Did not agree to ${sv.name}`, patient: p.id, appt: a.id });
      await log(c, "refused", `${p.name} did not agree to ${sv.name}`, p.id);
    });
  }),
  /** How late the doctor is today. Everyone who waits sees a later time. */
  "doctor.late": door("clinical", async (c, i) => {
    const me = (await doctors(c.db)).find((d) => d.id === c.me.id) ?? no("Only a doctor can be late here.", 403), mins = int(i, "mins", "Choose how many minutes.");
    if (mins < 0 || mins > 240) no("Choose between 0 and 240 minutes.");
    if (mins) await c.db.run("insert into lates (doctor, date, mins) values (?,?,?) on conflict (doctor, date) do update set mins = excluded.mins", me.id, c.now.date, mins); else await c.db.run("delete from lates where doctor = ? and date = ?", me.id, c.now.date);
    await log(c, "late", mins ? `${me.short} is ${plural(mins, "minute")} late` : `${me.short} is on time again`);
    return { say: mins ? `Reception sees that you are ${plural(mins, "minute")} late` : "You are on time again" };
  }),
  /** The tenant doctor sends a patient to the clinic. Only the name, the number and a few words about the wish go along. */
  "referral.send": door("clinical", async (c, i) => {
    if (c.me.role !== "tenant") no("Only the tenant doctor sends patients to the clinic.", 403);
    const p = await record(c, int(i, "patient", "Choose a patient.")), say = str(i, "say", 120);
    if (!yes(i, "agreed")) no(`Ask ${p.name} first if the clinic may have the name and the number.`);
    await quiet(c, say, p.id);
    if (await c.db.get("select 1 from leads where source = 'Tenant doctor' and name = ? and mobile = ? and status not in ('converted','lost')", p.name, p.mobile)) no(`Reception has ${p.name} on the list already.`);
    await c.db.run("insert into referrals (doctor, name, mobile, note, date, by) values (?,?,?,?,?,?)", c.me.id, p.name, p.mobile, say, c.now.date, c.me.id);
    await c.db.run("insert into leads (name, mobile, interest, source, status, next, offers, made, by) values (?,?,?,'Tenant doctor','new',?,0,?,?)", p.name, p.mobile, say, c.now.date, c.now.at, c.me.id);
    await log(c, "referral", `${await doctorName(c.db, c.me.id)} referred ${p.name}`, p.id);
    return { say: `Reception will call ${p.name}` };
  }),
  // ---------- enquiries ----------
  /** An enquiry becomes a patient with a booked visit, in one step or not at all. */
  "lead.confirm": door("leads", async (c, i) => {
    const l = await lead(c, i), doctor = int(i, "doctor", "Choose a doctor.");
    if (l.status === "converted") no("This enquiry is closed already.");
    const p = await become(c, l, i, await tenantDoctor(c.db, doctor) ? doctor : null);
    const v = await add(c, { patient: p.id, service: int(i, "service", "Choose a treatment."), doctor, date: isDate(i["date"]) ? i["date"] : no("Choose a date."), start: int(i, "start", "Choose a time.") }, "booked");
    return { say: v.say, id: p.id, appt: v.id, send: v.send };
  }),
  "lead.noanswer": door("leads", async (c, i) => {
    const l = await lead(c, i), tries = l.tries + 1, next = await openDay(c.db, c.now.date);
    if (["converted", "lost"].includes(l.status)) no("This enquiry is closed already.");
    const r = await undoable(c, "leads", l.id, `No answer from ${l.name}. It comes back ${next === addDays(c.now.date, 1) ? "tomorrow" : `on ${weekday(next)}`}`, async () => { await c.db.run("update leads set status = 'contacted', next = ?, tries = ? where id = ?", next, tries, l.id); await log(c, "lead", `${l.name}: no answer, call ${tries}`); });
    return { ...r, tries, ask: tries >= 3 };
  }),
};

