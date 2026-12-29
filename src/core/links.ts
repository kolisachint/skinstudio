import { can, type Ctx, type Door, doctors, door, log, patient, settings, visit } from "./access";
import { raise } from "./asks";
import { call, freePlan, settle, uncall } from "./flow";
import { bills } from "./bills";
import { cards, STATUS } from "./diary";
import { addDays, clock, type Db, digits, dmy, type In, int, isDate, list, need, no, type Now, opt, pick, str, weekday } from "./kit";
import type { RxLine } from "./people";

// The clinic's two doors to the outside: a request from the website, and private links to one visit, bill, prescription or consent text.
// Nobody signs in here, so these functions decide by themselves what a stranger may do. The server also limits how often they are called.

// ---------- private links ----------
// The key is 256 random bits and stands behind the # of the address, so it never reaches a server log. The clinic tells the patient a code of 6 digits on another way.
export type LinkKind = "visit" | "bill" | "rx" | "consent";
const WHAT: Record<LinkKind, string> = { visit: "Visit", bill: "Bill", rx: "Prescription", consent: "Consent text" };
const TRIES = 5, DAYS = 7;
const print = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const freshKey = (): string => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const freshCode = (): string => { const n = new Uint32Array(1); do crypto.getRandomValues(n); while ((n[0] ?? 0) >= 4_294_000_000); return String((n[0] ?? 0) % 1_000_000).padStart(6, "0"); };

/** Makes a link, and closes older ones for the same thing. The key and the code are shown once and never stored. */
export async function makeLink(c: Ctx, p: { id: number; name: string }, kind: LinkKind, ref: string | number, ends = addDays(c.now.date, DAYS), key = freshKey(), code = freshCode()) {
  await c.db.run("update links set closed = ? where patient = ? and kind = ? and ref = ? and closed is null", c.now.at, p.id, kind, String(ref));
  await uncall(c.db, "locked", `${p.id}-${kind}-${ref}`);
  await c.db.run("insert into links (hash, code, patient, kind, ref, made, by, ends) values (?,?,?,?,?,?,?,?)", await print(key), await print(`${key}:${code}`), p.id, kind, String(ref), c.now.at, c.me.id, ends);
  await log(c, "link", `Made a private link for ${p.name}: ${WHAT[kind].toLowerCase()}, open until ${dmy(ends)}`, p.id);
  return { say: "The link is ready", key, code, ends, what: WHAT[kind] };
}
const mayLink = (c: Ctx, k: LinkKind): boolean => (k !== "rx" || can(c, "clinical")) && (k !== "bill" || can(c, "money"));
const later = (a: string, b: string): string => (a > b ? a : b);
export const linkGets = {
  links: door("patients", async (c, i) => {
    const p = await patient(c, int(i, "patient"));
    const open = (await c.db.all<{ id: number; kind: LinkKind; ref: string; made: string; ends: string; opened: string | null; tries: number }>("select id, kind, ref, made, ends, opened, tries from links where patient = ? and closed is null and ends >= ? order by id desc", p.id, c.now.date))
      .filter((l) => mayLink(c, l.kind)).map((l) => ({ ...l, what: WHAT[l.kind], stuck: l.tries >= TRIES }));
    return { open, visits: (await cards(c, "a.patient = ? and a.date >= ? and a.status in ('booked','confirmed')", p.id, c.now.date)).slice(0, 4).map(({ id, date, start, what, treatment, service }) => ({ id, date, start, what, treatment, service })) };
  }),
} satisfies Record<string, Door<unknown>>;
export const linkActs = {
  "link.visit": door("book", async (c, i) => { const a = await visit(c, int(i, "id")), p = await patient(c, a.patient); return await makeLink(c, p, "visit", a.id, later(addDays(a.date, 1), addDays(c.now.date, DAYS))); }),
  "link.bill": door("money", async (c, i) => { const b = (await bills(c, "id = ?", str(i, "id")))[0] ?? no("That bill was not found.", 404); return await makeLink(c, await patient(c, b.patient), "bill", b.id); }),
  "link.rx": door("rx", async (c, i) => {
    const x = await c.db.get<{ patient: number; replaced: number | null }>("select patient, replaced from rx where id = ?", int(i, "id")) ?? no("That prescription was not found.", 404), p = await patient(c, x.patient);
    if (p.tenant !== null && c.me.id !== p.tenant) no("That prescription was not found.", 404);
    return x.replaced ? no("There is a newer version of this prescription. Send that one.") : await makeLink(c, p, "rx", int(i, "id"));
  }),
  "link.consent": door("patients", async (c, i) => {
    const p = await patient(c, int(i, "patient")), s = await c.db.get<{ id: number; treatment: number }>("select id, treatment from services where id = ? and active = 1", int(i, "service", "Choose the treatment."));
    return s?.treatment ? await makeLink(c, p, "consent", s.id) : no("This visit needs no signed form.");
  }),
  "link.close": door("patients", async (c, i) => {
    const l = await c.db.get<{ id: number; patient: number; kind: LinkKind }>("select id, patient, kind from links where id = ? and closed is null", int(i, "id")) ?? no("That link is closed already.", 404), p = await patient(c, l.patient);
    // Only links that this person has on the list.
    if (!mayLink(c, l.kind)) no("That link is closed already.", 404);
    await c.db.run("update links set closed = ? where id = ?", c.now.at, l.id); await log(c, "link", `Closed a private link of ${p.name}: ${WHAT[l.kind].toLowerCase()}`, p.id);
    return { say: "The link no longer opens" };
  }),
} satisfies Record<string, Door<unknown>>;

interface LRow { id: number; code: string; patient: number; kind: LinkKind; ref: string; ends: string; tries: number; opened: string | null; closed: string | null }
const GONE = "This link does not open. It may be too old, or it was replaced. Please ask the clinic for a new one.";
const outside = async (db: Db, now: Now, act: string, what: string, p: number | null) => await db.run("insert into audit (at, who, act, what, patient) values (?, null, ?, ?, ?)", now.at, act, what, p);
/** Checks key and code. A wrong code is counted even though it is refused, so this runs before anything that can be taken back. */
async function enter(db: Db, now: Now, i: In): Promise<LRow> {
  const key = str(i, "key", 100), code = digits(str(i, "code", 12)), hash = await print(key), proof = await print(`${key}:${code}`);
  const r = await db.tx(async (t): Promise<LRow | string> => {
    const l = await t.get<LRow & Record<string, never>>("select * from links where hash = ?", hash);
    if (!l || l.closed || l.ends < now.date || l.tries >= TRIES) return GONE;
    if (l.code !== proof) {
      await t.run("update links set tries = tries + 1 where id = ?", l.id);
      const left = TRIES - l.tries - 1;
      if (left === 0) { await outside(t, now, "link", "A private link was locked after 5 wrong codes", l.patient); await call(t, l.patient, "locked", `The private link is locked after 5 wrong codes: ${WHAT[l.kind].toLowerCase()}. Send a new one`, now.date, `${l.patient}-${l.kind}-${l.ref}`); }
      return left ? `That code is not right. You can try ${left === 1 ? "once more" : `${left} more times`}.` : GONE;
    }
    if (!l.opened) await outside(t, now, "link", `The private link was opened: ${WHAT[l.kind].toLowerCase()}`, l.patient);
    await t.run("update links set tries = 0, opened = ? where id = ?", now.at, l.id);
    return l;
  });
  return typeof r === "string" ? no(r, 403) : r;
}
/** What the patient sees: this one thing and no more. Notes, diagnosis and other visits stay out. */
export async function openLink(db: Db, now: Now, i: In) {
  const l = await enter(db, now, i), s = await settings(db), p = await db.get<{ name: string; guardian: string }>("select name, guardian from patients where id = ? and erased is null", l.patient) ?? no(GONE, 403);
  const base = { clinic: s.clinic, address: s.address, phone: s.phone, first: p.name.split(" ")[0] ?? "", ends: l.ends };
  if (l.kind === "visit") {
    const a = await db.get<{ date: string; start: number; mins: number; status: string; what: string; doctor: string; room: string; treatment: number; service: number; wants: string }>("select a.date, a.start, a.mins, a.status, a.service, a.wants, s.name as what, s.treatment, u.name as doctor, r.name as room from appts a join services s on s.id = a.service join users u on u.id = a.doctor join rooms r on r.id = a.room where a.id = ?", Number(l.ref)) ?? no(GONE, 403);
    return { ...base, kind: "visit" as const, ...a, treatment: a.treatment === 1, state: STATUS[a.status] ?? "", past: a.date < now.date || !["booked", "confirmed"].includes(a.status), asked: a.wants !== "", begun: a.date === now.date && a.start <= now.min, today: now.date, until: addDays(now.date, 90) };
  }
  if (l.kind === "bill") {
    const b = (await db.all<{ id: string; date: string; credit: number; cancelled: string | null }>("select id, date, credit, cancelled from invoices where id = ?", l.ref))[0] ?? no(GONE, 403);
    const lines = await db.all<{ label: string; qty: number; paise: number; discount: number }>("select label, qty, paise, discount from lines where invoice = ? order by id", b.id), pays = await db.all<{ date: string; mode: string; paise: number }>("select date, mode, paise from payments where invoice = ? order by id", b.id);
    const total = lines.reduce((t, x) => t + x.qty * x.paise - x.discount, 0) - b.credit, paid = pays.reduce((t, x) => t + x.paise, 0);
    return { ...base, kind: "bill" as const, id: b.id, date: b.date, cancelled: b.cancelled !== null, credit: b.credit, lines, pays, total, paid, due: b.cancelled ? 0 : total - paid };
  }
  if (l.kind === "rx") {
    const x = await db.get<{ at: string; lines: string; advice: string; follow: string | null; replaced: number | null; version: number; doctor: string; qual: string; reg: string }>("select x.at, x.lines, x.advice, x.follow, x.replaced, x.version, u.name as doctor, d.qual, d.reg from rx x join users u on u.id = x.doctor join doctors d on d.id = x.doctor where x.id = ?", Number(l.ref)) ?? no(GONE, 403);
    return { ...base, kind: "rx" as const, date: x.at.slice(0, 10), full: p.name, lines: list<RxLine>(x.lines).map(({ type, name, potency, form, dose, often, days }) => ({ type, name, potency, form, dose, often, days })), advice: x.advice, follow: x.follow, replaced: x.replaced !== null, version: x.version, doctor: x.doctor, qual: x.qual, reg: x.reg };
  }
  const sv = Number(l.ref), t = await db.get<{ body: string; version: number; what: string }>("select t.body, t.version, s.name as what from consent_texts t join services s on s.id = ? where t.kind = 'treatment' and t.active = 1 and (t.service = s.id or t.service is null) order by t.service is null, t.version desc", sv) ?? no(GONE, 403);
  return { ...base, kind: "consent" as const, what: t.what, body: t.body, version: t.version, guardian: p.guardian, signed: await db.get("select 1 from consents where patient = ? and kind = 'treatment' and service = ? and withdrawn is null", l.patient, sv) !== undefined, asked: await questioned(db, l.patient, l.ref) };
}
const questioned = async (db: Db, p: number, sv: string): Promise<boolean> => await db.get("select 1 from asks where kind = 'question' and patient = ? and ref = ? and status in ('open','coming')", p, sv) !== undefined;
export type Opened = Awaited<ReturnType<typeof openLink>>;
/** The few things a patient can do from a link. Each lands where the team works already: the visit itself, the list of calls, or a question to the doctor. */
export async function useLink(db: Db, now: Now, i: In): Promise<{ say: string }> {
  const l = await enter(db, now, i), step = pick(i, "step", ["confirm", "move", "cancel", "question"], "Choose one.");
  return await db.tx(async (t) => {
    if (l.kind === "consent" && step === "question") {
      const sv = Number(l.ref), what = (await t.get<{ name: string }>("select name from services where id = ?", sv))?.name ?? "";
      if (await questioned(t, l.patient, l.ref)) return { say: "We have your question" };
      const a = await t.get<{ id: number; doctor: number }>("select id, doctor from appts where patient = ? and service = ? and date >= ? and status in ('booked','confirmed','arrived') order by date, start, id", l.patient, sv, now.date)
        ?? await t.get<{ id: number; doctor: number }>("select id, doctor from appts where patient = ? and service = ? and status <> 'cancelled' order by date desc, start desc, id desc", l.patient, sv);
      const p = await t.get<{ tenant: number | null }>("select tenant from patients where id = ?", l.patient), doctor = a?.doctor ?? p?.tenant ?? (await doctors(t)).find((d) => !d.tenant && d.does.includes(sv))?.id;
      await raise(t, now, { kind: "question", by: null, ...(doctor ? { to: doctor } : { role: "owner" }), say: `Has a question about the consent for ${what}`, patient: l.patient, appt: a?.id ?? null, ref: l.ref });
      await outside(t, now, "link", `Has a question about the consent for ${what}`, l.patient);
      return { say: "Thank you. We will answer you before your visit" };
    }
    const a = l.kind === "visit" ? await t.get<{ id: number; status: string; date: string; start: number }>("select id, status, date, start from appts where id = ?", Number(l.ref)) : undefined;
    if (!a || step === "question") return no("This link cannot do that.", 403);
    if (!["booked", "confirmed"].includes(a.status) || a.date < now.date) no("This visit can no longer change here. Please call us.");
    if (step === "confirm") {
      if (a.status === "booked" || await t.get("select 1 from appts where id = ? and wants <> ''", a.id)) { await t.run("update appts set status = 'confirmed' where id = ?", a.id); await settle(t, a.id); await outside(t, now, "confirm", "Confirmed the visit through the private link", l.patient); }
      return { say: "Thank you. We expect you" };
    }
    if (step === "cancel") {
      if (a.date === now.date && a.start <= now.min) no("Your visit has begun by our clock. Please call us.");
      await t.run("update appts set status = 'cancelled', why = 'The patient cancelled on the private page', coming = '' where id = ?", a.id);
      // One call is enough. With a doctor's plan it leads back to that plan.
      const why = `Cancelled the visit on ${dmy(a.date)}, ${clock(a.start)}. Offer a new time`;
      await settle(t, a.id); if (!await freePlan(t, now.date, a.id, why, now.date)) await call(t, l.patient, "cancelled", why, now.date, String(a.id));
      await outside(t, now, "cancelled", `Cancelled the visit on ${dmy(a.date)} through the private link`, l.patient);
      return { say: "Your visit is cancelled. We will call you and offer a new time" };
    }
    const day = i["day"], part = i["part"] ? pick(i, "part", PARTS, "Please choose a time of day.").toLowerCase() : "", closed = (await settings(t)).closed;
    if (day !== undefined && day !== "" && (!isDate(day) || day < now.date || day > addDays(now.date, 90))) no("Please choose a day in the next three months.");
    if (isDate(day) && closed.includes(weekday(day))) no(`We are closed on ${weekday(day)}s. Please choose another day.`);
    const wants = isDate(day) ? `${weekday(day).slice(0, 3)} ${dmy(day)}${part ? `, ${part}` : ""}` : part ? `Any day, ${part}` : "Any other time", why = `Asks for another time: ${wants}`;
    await t.run("update appts set wants = ? where id = ?", wants, a.id);
    await call(t, l.patient, "move", why, now.date, String(a.id)); await outside(t, now, "link", why, l.patient);
    return { say: "We will call you. Your visit stays booked until then" };
  });
}

// ---------- a request from the website ----------
export const PARTS = ["Morning", "Afternoon", "Evening"] as const;
/** Puts the request on reception's list of enquiries. It books nothing and asks for nothing about health. */
export async function webRequest(db: Db, now: Now, i: In): Promise<{ say: string; id: number }> {
  if (str(i, "website")) return { say: "Thank you", id: 0 }; // Only a robot fills in the field that people cannot see.
  const name = need(i, "name", "Please write your name.", 2).slice(0, 80), mobile = digits(str(i, "mobile", 20)).slice(-10), s = await settings(db);
  if (mobile.length !== 10) no("Please write a mobile number with 10 digits.");
  const sv = await db.get<{ id: number; name: string }>("select id, name from services where id = ? and active = 1", opt(i, "service")) ?? no("Please choose what the visit is about."), day = i["date"];
  if (day !== undefined && day !== "" && (!isDate(day) || day < now.date || day > addDays(now.date, 90))) no("Please choose a day in the next three months.");
  if (isDate(day) && s.closed.includes(weekday(day))) no(`We are closed on ${weekday(day)}s. Please choose another day.`);
  const part = i["part"] ? pick(i, "part", PARTS, "Please choose a time of day.") : "", wish = isDate(day) ? `Would like ${weekday(day)} ${dmy(day)}${part ? `, ${part.toLowerCase()}` : ""}` : part ? `Would like a ${part.toLowerCase()}` : "Any day";
  return await db.tx(async (t) => {
    const number = `${mobile.slice(0, 5)} ${mobile.slice(5)}`, old = await t.get<{ id: number }>("select id from leads where mobile = ? and source = 'Website' and status = 'new'", number);
    if (old) { await t.run("update leads set name = ?, interest = ?, note = ?, next = ?, made = ?, service = ?, day = ?, part = ?, tries = 0 where id = ?", name, sv.name, wish, now.date, now.at, sv.id, isDate(day) ? day : null, part, old.id); return { say: "Thank you. We have your request", id: old.id }; } // The same words, or anybody could find out whose number has asked us before.
    const id = await t.run("insert into leads (name, mobile, interest, source, status, next, note, offers, made, by, service, day, part) values (?,?,?,'Website','new',?,?,0,?,null,?,?,?)", name, number, sv.name, now.date, wish, now.at, sv.id, isDate(day) ? day : null, part);
    await outside(t, now, "lead", `${name} asked for a visit on the website`, null);
    return { say: "Thank you. We have your request", id };
  });
}
