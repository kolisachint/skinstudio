import { can, type Ctx, doctorName, door, log, patient, patientSql, reads, ROLE, type Role, seesAllergies, settings, visit, visitSql } from "./access";
import { billable, bills } from "./bills";
import { addDays, type Db, dmy, type Id, type In, int, list, need, no, type Now, opt, plural, type Row, str, yes } from "./kit";
import { allergyIn, items, mayBuy, saleWarning } from "./stock";

// Questions and requests between the people of the clinic. docs/WORKFLOWS.md says which kinds there are and who sees each.

export type AskKind = "help" | "sale" | "refund" | "order" | "reaction" | "question" | "problem" | "refused" | "cash";
export interface NewAsk { kind: AskKind; by: Id | null; to?: Id | null; role?: Role | "any" | ""; urgent?: boolean; say?: string; patient?: Id | null; appt?: Id | null; invoice?: string | null; item?: Id | null; ref?: string }
/** Puts one request on the list of the person or the role it is for. Every other module uses this, too. */
export async function raise(db: Db, now: Now, a: NewAsk): Promise<Id> {
  return await db.run("insert into asks (kind, by, to_user, to_role, urgent, say, patient, appt, invoice, item, ref, made) values (?,?,?,?,?,?,?,?,?,?,?,?)", a.kind, a.by, a.to ?? null, a.role ?? "", a.urgent ? 1 : 0, a.say ?? "", a.patient ?? null, a.appt ?? null, a.invoice ?? null, a.item ?? null, a.ref ?? "", now.at);
}

/** One request as one person may read it. What this person may not see is empty. */
export interface AskCard {
  id: Id; kind: AskKind; urgent: boolean; title: string; say: string; by: string; byJob: string; to: string; made: string; patient: Id | null; patientName: string; appt: Id | null; invoice: string | null; item: Id | null; itemName: string;
  /** "closed" is on a card only when the one who asked took it back while this person was on the way. */
  status: "open" | "coming" | "answered" | "closed"; taken: string; answer: string; yes: boolean | null; mine: boolean; canAnswer: boolean; yesNo: boolean;
  /** "About a bill that you cannot open", when something is attached that this person has no right to. */
  cannot: string;
}
interface ARow extends Row {
  id: number; kind: string; by: number | null; to_user: number | null; to_role: string; urgent: number; say: string; patient: number | null; appt: number | null; invoice: string | null; item: number | null; ref: string; made: string; status: string; taken: number | null; answer: string; yes: number | null; used: string | null;
  byName: string | null; byShort: string | null; byRole: Role | null; toName: string | null; takenName: string | null; takenShort: string | null; person: string | null; tenant: number | null; allergies: string | null; what: string | null; thing: string | null; thingKind: string | null; contains: string | null; seesPerson: number; seesVisit: number; paidIn: number;
}
const LIVE = "a.status in ('open','coming')", YESNO = ["sale", "order"], SEEN = ["reaction", "refused", "cash", "problem", "question"], TAKE_BACK = ["help", "sale", "refund", "order"];
/** The requests that wait for this person: to them, to their role or to anyone. The owner also has the doctors' question about a sale, and what nobody else can answer, because that login is switched off. A reaction comes to the owner on a card of its own. A tenant doctor's patients stay with the tenant doctor and reception. */
function forMe(c: Ctx): string {
  const me = c.me.id, r = c.me.role, theirs = "exists (select 1 from patients z where z.id = a.patient and z.tenant is not null)";
  const any = r === "reception" ? "true" : r === "owner" ? `not ${theirs}` : r === "tenant" ? `exists (select 1 from patients z where z.id = a.patient and z.tenant = ${me})` : `not ${theirs} and not exists (select 1 from users x where x.id = a.by and x.role = 'tenant')`;
  const open = `(a.to_user = ${me} or (a.by is distinct from ${me} and (a.to_role = '${r}' or (a.to_role = 'any' and ${any})${r === "owner" ? ` or (a.kind not in ('help','reaction') and not ${theirs} and (a.to_role = 'doctor' or (a.to_user is not null and not exists (select 1 from users x where x.id = a.to_user and x.active = 1)) or (a.to_role = 'reception' and not exists (select 1 from users x where x.role = 'reception' and x.active = 1))))` : ""})))`;
  return r === "reception" ? `${open} and a.kind not in ('reaction','question','problem')` : open;
}
/** Somebody else is on the way already. Such a request still shows, but it does not call anyone else. */
const theirsNow = (r: { status: string; taken: number | null }, me: Id): boolean => r.status === "coming" && r.taken !== me;
/** Taken back today while this person was on the way. It shows until they have seen it. */
const goneSql = (c: Ctx): string => `a.status = 'closed' and a.taken = ${c.me.id} and a.by is distinct from ${c.me.id} and a.kind in (${TAKE_BACK.map((k) => `'${k}'`).join(",")}) and a.answered is null and a.used is null and a.say <> '' and a.closed >= '${c.now.date}'`;
/** The ones this person made. Reception made a call about a problem, but no reaction and no question. */
const byMe = (c: Ctx): string => `a.by = ${c.me.id} and a.to_user is distinct from ${c.me.id}${c.me.role === "reception" ? " and a.kind not in ('reaction','question')" : ""}`;
const rows = async (c: Ctx, where: string): Promise<ARow[]> => await c.db.all<ARow>(`select a.*, b.name as byName, b.role as byRole, bd.short as byShort, t.name as toName, k.name as takenName, kd.short as takenShort, p.name as person, p.tenant, p.allergies, s.name as what, i.name as thing, i.kind as thingKind, i.contains,
  case when ${patientSql(c, "p")} then 1 else 0 end as seesPerson, case when ${visitSql(c, "v")} then 1 else 0 end as seesVisit, case when a.kind = 'refund' then (select coalesce(sum(case when y.paise > 0 then y.paise else 0 end), 0) from payments y where y.invoice = a.invoice) else 0 end as paidIn from asks a left join users b on b.id = a.by left join doctors bd on bd.id = a.by left join users t on t.id = a.to_user left join users k on k.id = a.taken left join doctors kd on kd.id = a.taken
  left join patients p on p.id = a.patient left join appts v on v.id = a.appt left join services s on s.id = v.service left join items i on i.id = a.item where ${where}`);
/** Dr. Rohan, Kavita. */
const called = (name: string | null, short: string | null): string => short ?? name?.split(" ")[0] ?? "";
const stop = (s: string): string => s.replace(/[.\s]+$/, "");
async function card(c: Ctx, r: ARow): Promise<AskCard> {
  const desk = c.me.role === "reception", mine = r.by === c.me.id, kind = r.kind as AskKind, name = r.seesPerson === 1 ? r.person ?? "" : "", invoice = can(c, "money") ? r.invoice : null;
  const opens = r.item !== null && can(c, "stock") && !(desk && r.thingKind === "Consumable"), thing = opens || kind === "sale" ? r.thing ?? "" : "", who = name || "A patient";
  const title = {
    help: mine ? "You asked for help" : `${called(r.byName, r.byShort)} asks for help`, sale: `May ${name ? name.split(" ")[0] : "this patient"} have ${Number(r.ref) > 1 ? `${r.ref} × ` : ""}${thing}?`, refund: `${r.paidIn > 0 ? "Refund for" : "Cancel"} ${invoice ? `bill ${invoice}` : "a bill"}`, order: thing ? `Order ${thing}` : "Order for the shelf",
    reaction: name ? `Bad skin reaction, ${name}` : "Bad skin reaction", question: `${who} has a question about the consent`, problem: `${who} has a problem`, refused: `${who} did not agree to ${r.seesVisit === 1 && r.what ? r.what : "the treatment"}`, cash: `Counted cash differs on ${dmy(r.ref)}`,
  }[kind];
  // The reason for a refusal is not for reception. An allergy goes only to those who treat.
  const hit = kind === "sale" && r.seesPerson === 1 && await reads(c, r) ? allergyIn({ allergies: r.allergies ?? "[]" }, list<string>(r.contains)) : [];
  const say = kind === "refused" && desk ? "" : hit.length ? [r.say && stop(r.say), `${thing} contains ${hit.join(" and ").toLowerCase()}. ${name} is allergic to it`].filter(Boolean).join(". ") : r.say;
  return {
    id: r.id, kind, urgent: r.urgent === 1, title: r.status === "closed" ? `No longer needed: ${title}` : title, say, by: r.byName ?? (kind === "question" ? "The patient" : "The app"), byJob: r.byRole ? ROLE[r.byRole] : "", to: r.toName ?? (r.to_role === "any" ? "Anyone free" : ROLE[r.to_role as Role] ?? ""), made: r.made,
    patient: name ? r.patient : null, patientName: name, appt: r.seesVisit === 1 ? r.appt : null, invoice, item: opens ? r.item : null, itemName: thing, status: r.status as AskCard["status"], taken: r.takenName ?? "",
    answer: kind === "problem" && desk && r.status === "answered" ? `${called(r.takenName, r.takenShort)} has seen it` : r.answer, yes: r.yes === null ? null : r.yes === 1, mine,
    canAnswer: ["open", "coming"].includes(r.status) && await c.db.get(`select 1 from asks a where a.id = ? and ${forMe(c)}`, r.id) !== undefined, yesNo: YESNO.includes(kind),
    cannot: kind !== "help" ? "" : r.invoice && !invoice ? "About a bill that you cannot open" : r.item !== null && !opens ? "About a stock item that you cannot open" : r.patient !== null && !name ? "About a patient whose file you cannot open" : r.appt !== null && r.seesVisit !== 1 ? "About a visit that you cannot open" : "",
  };
}
/** The three numbers on Today. */
export async function askCounts(c: Ctx): Promise<{ asks: number; urgent: number; answered: number }> {
  const w = (await c.db.all<{ urgent: number; status: string; taken: number | null }>(`select a.urgent, a.status, a.taken from asks a where ${LIVE} and ${forMe(c)}`)).filter((x) => !theirsNow(x, c.me.id)), gone = (await c.db.get<{ n: number }>(`select count(*) n from asks a where ${goneSql(c)}`))?.n ?? 0;
  return { asks: w.length + gone, urgent: w.filter((x) => x.urgent === 1).length, answered: (await c.db.get<{ n: number }>(`select count(*) n from asks a where a.status = 'answered' and ${byMe(c)}`))?.n ?? 0 };
}
/** The first four of them, in words. */
export async function firstAsks(c: Ctx): Promise<{ id: Id; title: string; urgent: boolean }[]> {
  const w = (await rows(c, `((${LIVE} and ${forMe(c)}) or (${goneSql(c)})) order by a.urgent desc, a.made, a.id`)).filter((r) => !theirsNow(r, c.me.id)).slice(0, 4);
  return await Promise.all(w.map(async (r) => { const { id, title, urgent } = await card(c, r); return { id, title, urgent }; }));
}
/** Somebody left or has another job now. What waits for them goes to the others with the job, or to the owner. */
export async function handOver(db: Db, user: Id, role: Role): Promise<void> {
  const left = await db.get("select 1 from users where role = ? and active = 1 and id <> ?", role, user) !== undefined, to = left ? role : "owner";
  await db.run("update asks set to_user = null, to_role = ? where to_user = ? and status in ('open','coming')", to, user);
  await db.run("update asks set status = 'open', taken = null where taken = ? and status = 'coming'", user);
  if (!left) await db.run("update asks set to_role = 'owner' where to_role = ? and status in ('open','coming')", role);
}
/** The allergies are other ones now, so a yes to a sale from before no longer counts. */
export const endYes = async (db: Db, patient: Id): Promise<void> => { await db.run("update asks set used = 'changed' where kind = 'sale' and patient = ? and yes = 1 and used is null", patient); };
/** The people this person may ask by name. The tenant doctor runs a practice of their own, so only reception and the owner turn to them, and the other way round. */
const team = async (c: Ctx): Promise<{ id: Id; name: string; job: string; role: Role }[]> => (await c.db.all<{ id: number; name: string; role: Role }>("select id, name, role from users where active = 1 and id <> ? order by id", c.me.id))
  .filter((u) => (c.me.role === "tenant" ? ["owner", "reception"].includes(u.role) : u.role !== "tenant" || ["owner", "reception"].includes(c.me.role))).map((u) => ({ ...u, job: ROLE[u.role] }));

// ---------- orders and sales, read by other modules ----------
export interface Order { by: string; at: string; ordered: boolean }
/** What the owner was asked to order, for each item. An order that brought nothing in 30 days no longer counts. */
export async function orders(c: Ctx): Promise<Map<Id, Order>> {
  return new Map((await c.db.all<{ item: number; name: string; made: string; yes: number | null; answered: string | null }>("select a.item, u.name, a.made, a.yes, a.answered from asks a join users u on u.id = a.by where a.kind = 'order' and (a.status in ('open','coming') or (a.yes = 1 and a.used is null and a.answered >= ?)) order by a.id", addDays(c.now.date, -30)))
    .map((a) => [a.item, { by: a.name, at: a.yes === 1 ? a.answered ?? a.made : a.made, ordered: a.yes === 1 }]));
}
/** New stock came, so the order is over. */
export const arrived = async (c: Ctx, item: Id): Promise<void> => { await c.db.run("update asks set status = 'closed', closed = ?, used = coalesce(used, ?) where kind = 'order' and item = ? and (status <> 'closed' or yes = 1) and used is null", c.now.at, c.now.at, item); };
/** The owner did what was asked on the bill, so the request is answered by itself. */
export const returned = async (c: Ctx, invoice: string, answer: string): Promise<void> => { await c.db.run("update asks set status = 'answered', taken = ?, answer = ?, yes = 1, answered = ? where kind = 'refund' and invoice = ? and status in ('open','coming')", c.me.id, answer, c.now.at, invoice); };

export const askGets = {
  asks: door(null, async (c) => {
    const w = (await rows(c, `((${LIVE} and ${forMe(c)}) or (${goneSql(c)})) order by a.urgent desc, a.made, a.id`)).sort((a, b) => Number(theirsNow(a, c.me.id)) - Number(theirsNow(b, c.me.id))), m = await rows(c, `a.status <> 'closed' and ${byMe(c)} order by case when a.status = 'answered' then 0 else 1 end, a.id desc`);
    return { waiting: await Promise.all(w.map((r) => card(c, r))), mine: await Promise.all(m.map((r) => card(c, r))), team: await team(c) };
  }),
};

const HAS: Record<string, string> = { any: "Everyone has", owner: "The owner has", doctor: "The doctors have", reception: "Reception has", staff: "The treatment staff have" };
const THEM: Record<string, string> = { any: "anyone free", owner: "the owner", doctor: "the doctors", reception: "reception", staff: "the treatment staff" };
/** Whom a request goes to: one person, a role, or anyone free. */
async function target(c: Ctx, i: In): Promise<{ user: Id | null; role: Role | "any" | ""; has: string; label: string; desk: boolean; clinic: boolean; tenant: boolean }> {
  const to = i["to"], t = await team(c);
  if (typeof to === "number") {
    const u = t.find((x) => x.id === to) ?? no("Choose who should help."), short = called(u.name, (await c.db.get<{ short: string }>("select short from doctors where id = ?", u.id))?.short ?? null);
    return { user: u.id, role: "", has: `${short} has`, label: short, desk: u.role === "reception", clinic: u.role === "doctor" || u.role === "staff", tenant: u.role === "tenant" };
  }
  if (typeof to !== "string" || !Object.hasOwn(HAS, to)) return no("Choose who should help.");
  if (to !== "any" && !t.some((u) => u.role === to)) no("Nobody with this job is here. Choose someone else.");
  return { user: null, role: to as Role | "any", has: HAS[to] ?? "", label: to === "any" ? "anyone free" : ROLE[to as Role].toLowerCase(), desk: to === "any" || to === "reception", clinic: to === "doctor" || to === "staff", tenant: false };
}
/** The clinic's doctors and staff do not hear about a tenant doctor's patient, and the tenant doctor not about the clinic's. */
async function apart(c: Ctx, t: { clinic: boolean; tenant: boolean }, who: Id | null, tenant?: number | null): Promise<void> {
  if (who === null) return;
  const of = tenant === undefined ? (await c.db.get<{ tenant: number | null }>("select tenant from patients where id = ?", who))?.tenant ?? null : tenant;
  if (of !== null && t.clinic) no(`This is about a patient of the tenant doctor. Only ${c.me.role === "reception" ? `${await doctorName(c.db, of)}` : "reception"} can take it.`);
  if (of === null && t.tenant) no("This is about a patient of the clinic. The tenant doctor cannot take it.");
}
/** Reception reads this text. Whoever may read the record is stopped from naming an allergy or a diagnosis in it. The refusal never says which word it was. */
export async function quiet(c: Ctx, text: string, who: Id | null): Promise<void> {
  // Nobody learns anything about a patient whom they may not see.
  const p = who === null || !text ? undefined : await c.db.get<{ tenant: number | null; allergies: string }>(`select p.tenant, p.allergies from patients p where p.id = ? and ${patientSql(c)}`, who);
  if (!p || !await seesAllergies(c, p)) return;
  if (await loud(c, text, who, p.allergies, await reads(c, p))) no("Reception reads this too. Write it without the allergy or the diagnosis.");
}
async function loud(c: Ctx, text: string, who: Id | null, allergies: string, diagnosis: boolean): Promise<boolean> {
  const words = (await settings(c.db)).receptionAllergies ? [] : list<string>(allergies), low = text.toLowerCase();
  if (diagnosis) words.push(...(await c.db.all<{ d: string }>("select distinct diagnosis as d from rx where patient = ? and diagnosis <> ''", who)).map((x) => x.d));
  return words.some((w) => w.trim() !== "" && low.includes(w.trim().toLowerCase()));
}
const SAY = 300;
/** A request that waits for me, before I do something with it. */
async function waiting(c: Ctx, i: In): Promise<ARow> {
  const id = int(i, "id"), r = (await rows(c, `a.id = ${id} and (${forMe(c)})`))[0];
  if (!r) return no("That request was not found.", 404);
  return ["open", "coming"].includes(r.status) ? r : no(r.status === "answered" ? `${called(r.takenName, r.takenShort) || "Someone"} has answered this already.` : "This request is closed.");
}
const from = (r: ARow): string => (r.byName ? `the request of ${called(r.byName, r.byShort)}` : "a request");

export const askActs = {
  /** Asks a colleague for help. What is attached opens only for those who may see it. */
  "ask.make": door(null, async (c, i) => {
    const t = await target(c, i), say = need(i, "say", "Write what you need.", 2).slice(0, SAY), v = opt(i, "appt"), b = str(i, "invoice", 20), item = opt(i, "item");
    if (b && !can(c, "money")) no("Your login cannot do this.", 403);
    if (item !== null && !can(c, "stock")) no("Your login cannot do this.", 403);
    const a = v === null ? null : await visit(c, v), inv = b ? (await bills(c, "id = ?", b))[0] ?? no("That bill was not found.", 404) : null, given = opt(i, "patient"), who = given ?? a?.patient ?? inv?.patient ?? null;
    const p = who === null ? null : await patient(c, who);
    await apart(c, t, who, p?.tenant);
    if ((a && a.patient !== who) || (inv && inv.patient !== who)) no("This visit or bill is of another patient.");
    if (item !== null && !(await items(c, `id = ${item}${c.me.role === "reception" ? " and kind <> 'Consumable'" : ""}`))[0]) no("That item was not found.", 404);
    if (t.desk) await quiet(c, say, who);
    const id = await raise(c.db, c.now, { kind: "help", by: c.me.id, to: t.user, role: t.role, urgent: yes(i, "urgent"), say, patient: who, appt: a?.id ?? null, invoice: inv?.id ?? null, item });
    await log(c, "ask", `Asked ${t.label} for help`, who);
    // With "anyone", only some people see a question of the tenant doctor or about one of those patients.
    const has = t.role !== "any" ? t.has : p?.tenant ? (c.me.role === "tenant" ? "Reception has" : c.me.role === "reception" ? `${await doctorName(c.db, p.tenant)} has` : `${await doctorName(c.db, p.tenant)} and reception have`) : c.me.role === "tenant" ? "Reception and the owner have" : t.has;
    return { say: `${has} your question`, id };
  }),
  "ask.coming": door(null, async (c, i) => {
    const r = await waiting(c, i);
    if (r.status === "coming") no(r.taken === c.me.id ? "They know that you are coming." : `${called(r.takenName, r.takenShort)} is on the way already.`);
    await c.db.run("update asks set status = 'coming', taken = ? where id = ?", c.me.id, r.id);
    await log(c, "ask", `Is coming for ${from(r)}`, r.patient);
    return { say: r.byName ? `${called(r.byName, r.byShort)} sees that you are coming` : "You are on it" };
  }),
  "ask.answer": door(null, async (c, i) => {
    const r = await waiting(c, i), yesNo = YESNO.includes(r.kind), v = i["yes"];
    if (r.kind === "refused") no("There is nothing to answer here. Mark it as seen.");
    if (yesNo && typeof v !== "boolean") no("Choose yes or no.");
    if (r.kind === "refund" && v === true) no(`${r.paidIn > 0 ? "Return the money on" : "Cancel"} the bill. That answers the request.`);
    const say = yesNo ? str(i, "say", SAY) : need(i, "say", r.kind === "refund" ? "Write why not." : "Write your answer.", 2).slice(0, SAY);
    if (r.byRole === "reception" && r.kind !== "problem") await quiet(c, say, r.patient);
    // Nobody waits for the answer to a question that came from outside or from the app.
    await c.db.run("update asks set status = ?, taken = ?, answer = ?, yes = ?, answered = ?, closed = ? where id = ?", r.by === null ? "closed" : "answered", c.me.id, say, yesNo ? (v === true ? 1 : 0) : r.kind === "refund" ? 0 : null, c.now.at, r.by === null ? c.now.at : null, r.id);
    if (r.kind === "sale") {
      await log(c, "ask", v === true ? `Allowed ${r.thing} for ${r.person}, once, today` : `Did not allow ${r.thing} for ${r.person}`, r.patient);
      return { say: v === true ? `${r.person} can have ${r.thing} once, today` : "Reception knows that it is a no" };
    }
    if (r.kind === "order") { await log(c, "ask", `${v === true ? "Ordered" : "Did not order"} ${r.thing}`); return { say: v === true ? `${r.thing} is marked as ordered` : "Your answer is sent" }; }
    await log(c, "ask", `Answered ${from(r)}`, r.patient);
    return { say: r.byName ? `${called(r.byName, r.byShort)} has your answer` : "Your answer is saved" };
  }),
  "ask.pass": door(null, async (c, i) => {
    const r = await waiting(c, i);
    if (r.kind !== "help") no("Only a question from a colleague can go to someone else.");
    const t = await target(c, i);
    if (t.user !== null && t.user === r.by) no(`${called(r.byName, r.byShort)} asked this. Answer it instead.`);
    // The one who asked gets no question of their own.
    if (t.role !== "" && t.role !== "any" && !await c.db.get("select 1 from users where role = ? and active = 1 and id <> ? and id is distinct from ?", t.role, c.me.id, r.by)) no("Nobody else with this job is here. Choose someone else.");
    await apart(c, t, r.patient, r.tenant);
    // Whoever passes it on may not know that a word in it is a diagnosis, so all of the patient's words count.
    if (t.desk && r.byRole !== "reception" && r.patient !== null && await loud(c, r.say, r.patient, r.allergies ?? "[]", true)) no("Something in this question is not for reception. Answer it yourself, or give it to a doctor.");
    await c.db.run("update asks set to_user = ?, to_role = ?, status = 'open', taken = null where id = ?", t.user, t.role, r.id);
    await log(c, "ask", `Passed ${from(r)} to ${t.label}`, r.patient);
    return { say: `${t.has} the question now` };
  }),
  "ask.close": door(null, async (c, i) => {
    const gone = (await rows(c, `a.id = ${int(i, "id")} and ${goneSql(c)}`))[0];
    if (gone) { await c.db.run("update asks set used = ? where id = ?", c.now.at, gone.id); return { say: "Marked as seen" }; }
    const own = (await rows(c, `a.id = ${int(i, "id")} and ${byMe(c)}`))[0], r = own ?? await waiting(c, i);
    if (r.status === "closed") no("This request is closed.");
    // Nobody can make a warning vanish before the person it is for has seen it.
    if (own && r.status !== "answered" && !TAKE_BACK.includes(r.kind)) no("This stays until the person it is for has seen it.");
    if (!own && !SEEN.includes(r.kind)) no("Answer this one instead.");
    // The person who reported a problem still learns that the doctor has seen it.
    if (!own && r.kind === "problem" && r.by !== null) await c.db.run("update asks set status = 'answered', taken = ?, answer = 'Seen', answered = ? where id = ?", c.me.id, c.now.at, r.id);
    else await c.db.run(`update asks set status = 'closed', closed = ?${own ? "" : ", taken = ?"} where id = ?`, c.now.at, ...(own ? [] : [c.me.id]), r.id);
    await log(c, "ask", !own ? `Has seen ${from(r)}` : r.status === "answered" ? `Has read the answer of ${called(r.takenName, r.takenShort) || "the clinic"}` : `Took back a request to ${r.toName ?? THEM[r.to_role] ?? "a colleague"}`, r.patient);
    return { say: own ? "Closed" : "Marked as seen" };
  }),
  /** A sale that an allergy stops. The clinic's doctors decide, and a yes opens it once, today, for the quantity that was asked. */
  "ask.sale": door("money", async (c, i) => {
    const p = await billable(c, i), it = (await items(c, `active = 1 and kind <> 'Consumable' and id = ${int(i, "item", "Choose an item.")}`))[0] ?? no("That item was not found.", 404), w = await saleWarning(c, it, p), qty = opt(i, "qty") ?? 1;
    if (qty < 1 || qty > 99) no("Choose how many.");
    if (!await mayBuy(c.db, c, it, p.id)) no(`${it.name} needs a prescription first. The doctor writes it in the visit.`);
    if (w?.allowed) no(`A doctor has allowed this already. Make the bill today.`);
    if (!w?.stop) no("Nothing stops this sale. Make the bill.");
    if (await c.db.get("select 1 from asks where kind = 'sale' and patient = ? and item = ? and status in ('open','coming')", p.id, it.id)) no("The doctors have this question already.");
    const id = await raise(c.db, c.now, { kind: "sale", by: c.me.id, role: "doctor", say: str(i, "say", SAY), patient: p.id, item: it.id, ref: String(qty) });
    await log(c, "ask", `Asked the doctors about ${qty > 1 ? `${qty} × ` : ""}${it.name} for ${p.name}`, p.id);
    return { say: "The doctors have your question", id };
  }),
  "ask.refund": door("money", async (c, i) => {
    const b = (await bills(c, "id = ?", str(i, "invoice", 20)))[0] ?? no("That bill was not found.", 404), say = need(i, "say", b.paid > 0 ? "Write why the money goes back." : "Write why the bill should go.", 3).slice(0, SAY);
    if (can(c, "owner")) no("You can do this on the bill yourself.");
    if (b.cancelled) no("That bill is cancelled.");
    if (await c.db.get("select 1 from asks where kind = 'refund' and invoice = ? and status in ('open','coming')", b.id)) no("The owner has this request already.");
    const id = await raise(c.db, c.now, { kind: "refund", by: c.me.id, role: "owner", say, patient: b.patient, invoice: b.id });
    await log(c, "ask", b.paid > 0 ? `Asked the owner for a refund on ${b.id}` : `Asked the owner to cancel ${b.id}`, b.patient);
    return { say: "The owner has your request", id };
  }),
  "ask.order": door("stock", async (c, i) => {
    const it = (await items(c, `active = 1 and id = ${int(i, "item", "Choose an item.")}${c.me.role === "reception" ? " and kind <> 'Consumable'" : ""}`))[0] ?? no("That item was not found.", 404), qty = opt(i, "qty"), old = (await orders(c)).get(it.id), own = can(c, "owner");
    if (qty !== null && (qty < 1 || qty > 100_000)) no("Write how many to order.");
    if (old?.ordered) no(`${it.name} is ordered already.`);
    if (old && !own) no("This is on the owner's list already.");
    if (old) no("This is on your list already. Answer it there.");
    const id = await raise(c.db, c.now, { kind: "order", by: c.me.id, role: "owner", say: [qty === null ? "" : plural(qty, it.unit), str(i, "say", SAY)].filter(Boolean).join(". "), item: it.id });
    // The owner needs nobody's yes.
    if (own) await c.db.run("update asks set status = 'closed', taken = ?, yes = 1, answered = ?, closed = ? where id = ?", c.me.id, c.now.at, c.now.at, id);
    await log(c, "ask", own ? `Ordered ${it.name}` : `Asked the owner to order ${it.name}`);
    return { say: own ? `${it.name} is marked as ordered` : "The owner has your request", id };
  }),
};
