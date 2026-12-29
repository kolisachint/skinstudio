import { type ARow, can, type Ctx, doctorName, door, log, patient, record, reads, seesAllergies, settings, tenantDoctor, treats, visit } from "./access";
import { addDays, type Db, daysFrom, type Id, type In, int, isDate, list, need, no, opt, pick, plural, str, yes, inr } from "./kit";
import { cards, service } from "./diary";
import { bill, type NewLine, packUsed } from "./bills";
import { call, followUp, openDay, uncall } from "./flow";
import { raise } from "./asks";
import { allergyIn, take } from "./stock";

// The visit itself: consent, the session record, and finishing, which does the paperwork.

export interface Pack { id: number; name: string; total: number; used: number; expiry: string; service: number; closed: string | null }
const PACKS = "select k.*, (select count(*) from pack_uses u where u.pack = k.id and u.reversed is null) as used from packs k";
export const packs = async (db: Db, p: Id): Promise<Pack[]> => await db.all<Pack & Record<string, never>>(`${PACKS} join invoices i on i.id = k.invoice where k.patient = ? and i.cancelled is null order by k.expiry desc`, p);
/** A package with a session that nobody else has booked. */
export async function cover(db: Db, p: Id, sv: Id, on: string): Promise<Pack | undefined> {
  const held = new Map((await db.all<{ pack: number; n: number }>("select pack, count(*) n from appts where patient = ? and pack is not null and status in ('booked','confirmed','arrived','inroom') group by pack", p)).map((x) => [x.pack, x.n]));
  return (await packs(db, p)).filter((k) => k.service === sv && k.closed === null && k.expiry >= on).reverse().find((k) => k.total - k.used - (held.get(k.id) ?? 0) > 0);
}
/** The price of a package and its bill are for people who handle money. */
export const withoutPrice = (c: Ctx, k: Pack): Pack => { if (can(c, "money")) return k; const { paise: _, invoice: __, ...rest } = k as Pack & { paise?: number; invoice?: string }; return rest; };
/** Gives each open visit without a package the one that covers it: after a sale, more time, a session given back, or when another package is gone. */
export async function attach(db: Db, p: Id, today: string): Promise<void> {
  const OPEN = "status in ('booked','confirmed','arrived','inroom')";
  await db.run(`update appts set pack = null where patient = ? and ${OPEN} and pack in (select k.id from packs k join invoices i on i.id = k.invoice where k.closed is not null or i.cancelled is not null)`, p);
  for (const a of await db.all<{ id: number; service: number; date: string }>(`select id, service, date from appts where patient = ? and date >= ? and pack is null and ${OPEN} order by date, start, id`, p, today)) {
    const k = await cover(db, p, a.service, a.date);
    if (k) await db.run("update appts set pack = ? where id = ?", k.id, a.id);
  }
}
export interface Member { id: number; plan: number; name: string; discount: number; includes: { service: number; qty: number }[]; status: string; since: string; paid_from: string; paid_to: string; paise: number }
export async function member(db: Db, p: Id, on: string): Promise<Member | undefined> {
  const m = await db.get("select m.*, l.name, l.discount, l.includes, l.paise from members m join member_plans l on l.id = m.plan where m.patient = ? and m.status = 'active' and m.paid_from <= ? and m.paid_to >= ? order by m.id desc", p, on, on);
  return m ? ({ ...m, includes: JSON.parse(String(m["includes"])) } as unknown as Member) : undefined;
}
export const usedOf = async (db: Db, m: Member, sv: Id): Promise<number> => (await db.get<{ n: number }>("select count(*) n from member_uses where member = ? and service = ? and date between ? and ?", m.id, sv, m.paid_from, m.paid_to))?.n ?? 0;

type Plan = { kind: "tenant" | "pack" | "member" | "bill"; say: string; pack?: Pack; member?: Member };
/** How this visit will be paid for. The same answer is shown before finishing and used while finishing. */
async function plan(c: Ctx, a: ARow): Promise<Plan> {
  if (await tenantDoctor(c.db, a.doctor)) return { kind: "tenant", say: `${await doctorName(c.db, a.doctor)} bills this visit. Nothing goes on the clinic's books.` };
  const k = a.pack ? (await packs(c.db, a.patient)).find((x) => x.id === a.pack) : undefined;
  if (k && k.closed === null && k.used < k.total && k.expiry >= a.date) return { kind: "pack", pack: k, say: `Takes 1 session off the package. ${plural(k.total - k.used - 1, "session")} will be left.` };
  const m = await member(c.db, a.patient, a.date), inc = m?.includes.find((x) => x.service === a.service);
  if (m && inc && await usedOf(c.db, m, a.service) < inc.qty) return { kind: "member", member: m, say: `Included in the ${m.name} membership this month.` };
  return { kind: "bill", ...(m ? { member: m } : {}), say: `${k ? "The package has no session to use, so this makes a bill" : "Makes the bill"}${m && m.discount ? ` with ${m.discount}% off for the ${m.name} membership` : ""}.` };
}

export const SKIN = ["No reaction", "Mild redness", "Other reaction"] as const;
interface Rec { area: string; energy: string; pulse: string; passes: string; shots: string; skin: string; adverse: string; note: string; next: string | null; operator: number | null }
async function readRecord(c: Ctx, i: In): Promise<Rec> {
  const next = i["next"];
  if (next && !isDate(next)) no("Choose the next session date.");
  const operator = opt(i, "operator");
  if (operator && !await c.db.get("select 1 from users where id = ? and active = 1 and role in ('owner','doctor','staff')", operator)) no("Choose who did the session.");
  return { area: str(i, "area"), energy: str(i, "energy", 60), pulse: str(i, "pulse", 60), passes: str(i, "passes", 60), shots: str(i, "shots", 60), skin: str(i, "skin", 40), adverse: str(i, "adverse", 1000), note: str(i, "note", 2000), next: isDate(next) ? next : null, operator };
}
function gap(r: Rec): void {
  if (!r.area) no("Write the body area.");
  if (!SKIN.includes(r.skin as "No reaction")) no("Choose how the skin reacted.");
  if (r.skin === "Other reaction" && r.adverse.length < 3) no("Write what happened and what you did.");
}
/** What this visit uses up and this patient does not tolerate: the treatment's own supplies and what staff took besides. */
async function harms(c: Ctx, a: ARow, own: { item: number }[], allergies: string): Promise<{ name: string; hit: string[] }[]> {
  if (allergies === "[]") return [];
  const ids = new Set([...own.map((u) => u.item), ...(await c.db.all<{ item: number }>("select item from moves where ref = ? group by item having sum(qty) < 0", `visit-${a.id}`)).map((x) => x.item)]);
  return (await c.db.all<{ id: number; name: string; contains: string }>("select id, name, contains from items order by id")).filter((x) => ids.has(x.id)).map((x) => ({ name: x.name, hit: allergyIn({ allergies }, list<string>(x.contains)) })).filter((x) => x.hit.length > 0);
}
/** Stops the paperwork until somebody has checked it with the patient. Returns the words for the record. */
async function careful(c: Ctx, a: ARow, own: { item: number }[], i: In): Promise<string> {
  const p = await c.db.get<{ name: string; allergies: string; tenant: number | null }>("select name, allergies, tenant from patients where id = ?", a.patient) ?? no("That visit was not found.", 404), w = await harms(c, a, own, p.allergies), x = w[0];
  if (!x) return "";
  if (!yes(i, "checked")) no(await seesAllergies(c, p) ? `${x.name} contains ${x.hit.join(" and ").toLowerCase()}. ${p.name} is allergic to it. Check this with the patient first.` : `Ask the doctor before you use ${x.name} for ${p.name}.`);
  return `, allergy checked for ${w.map((y) => y.name).join(" and ")}`;
}
/** "Other reaction" goes once to the visit's doctor and to the owner, and reception calls on the next open day. The words stay in the record. A tenant doctor's patient stays with that doctor. */
async function reacted(c: Ctx, a: ARow, r: Rec, what: string): Promise<void> {
  if (r.skin !== "Other reaction") {
    // It was a mistake. The warnings go, and a real reaction later warns again.
    await c.db.run("update asks set status = case when status in ('open','coming') then 'closed' else status end, closed = coalesce(closed, ?), used = 'corrected' where kind = 'reaction' and appt = ? and used is null", c.now.at, a.id);
    return await uncall(c.db, "reaction", String(a.id));
  }
  const tenant = await tenantDoctor(c.db, a.doctor);
  if (!await c.db.get("select 1 from asks where kind = 'reaction' and appt = ? and used is null", a.id)) {
    const say = `Other reaction after ${what}`, boss = (await c.db.get<{ role: string }>("select role from users where id = ?", a.doctor))?.role === "owner";
    if (a.doctor !== c.me.id) await raise(c.db, c.now, { kind: "reaction", by: c.me.id, to: a.doctor, urgent: true, say, patient: a.patient, appt: a.id });
    if (!tenant && !boss && c.me.role !== "owner") await raise(c.db, c.now, { kind: "reaction", by: c.me.id, role: "owner", urgent: true, say, patient: a.patient, appt: a.id });
  }
  if (!tenant) await call(c.db, a.patient, "reaction", `Ask how the skin is after ${what}`, await openDay(c.db, c.now.date), String(a.id));
}
async function save(c: Ctx, a: ARow, r: Rec, locked: boolean): Promise<void> {
  await c.db.run(`insert into treatments (appt, patient, area, operator, energy, pulse, passes, shots, skin, adverse, note, next, by, at, locked) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    on conflict (appt) do update set area=excluded.area, operator=excluded.operator, energy=excluded.energy, pulse=excluded.pulse, passes=excluded.passes, shots=excluded.shots, skin=excluded.skin, adverse=excluded.adverse, note=excluded.note, next=excluded.next, by=excluded.by, at=excluded.at, locked=excluded.locked`,
    a.id, a.patient, r.area, r.operator, r.energy, r.pulse, r.passes, r.shots, r.skin, r.adverse, r.note, r.next, c.me.id, c.now.at, locked ? 1 : 0);
}

export const visitGets = {
  visit: door("diary", async (c, i) => {
    const a = await visit(c, int(i, "id")), sv = await service(c.db, a.service), card = (await cards(c, "a.id = ?", a.id))[0] ?? no("That visit was not found.", 404);
    const p = await c.db.get<{ tenant: number | null; mobile: string; allergies: string; guardian: string; age: number | null; asked: string | null; asked_by: number | null }>("select * from patients where id = ?", a.patient) ?? no("That visit was not found.", 404);
    const chart = await reads(c, p) || c.me.role === "staff", k = (await packs(c.db, a.patient)).find((x) => x.id === a.pack), notes = await reads(c, p);
    const uses = await Promise.all(sv.uses.map(async (u) => ({ ...u, name: (await c.db.get<{ name: string }>("select name from items where id = ?", u.item))?.name ?? "" }))), bad = new Map((await harms(c, a, sv.uses, p.allergies)).map((x) => [x.name, x.hit])), open = await seesAllergies(c, p);
    const warn = (name: string): string => { const hit = bad.get(name); return !hit ? "" : open ? `Contains ${hit.join(" and ").toLowerCase()}` : "Ask the doctor before you use this"; };
    return {
      ...card, allergies: card.flag ? (JSON.parse(p.allergies) as string[]) : [], mobile: c.me.role === "staff" ? "" : p.mobile, writes: await treats(c, a), pack: k && c.me.role !== "tenant" ? withoutPrice(c, k) : null,
      late: a.date < c.now.date || (a.date === c.now.date && a.start <= c.now.min), today: a.date === c.now.date, note: notes ? a.note : "", by: a.by && notes ? await doctorName(c.db, a.by) : "",
      will: await treats(c, a) && a.status === "inroom" ? (await plan(c, a)).say : "",
      record: chart ? (await c.db.get("select t.*, (select name from users u where u.id = t.operator) as operatorName from treatments t where t.appt = ?", a.id) ?? null) : null,
      last: chart && sv.treatment ? (await c.db.get("select t.area, t.energy, t.pulse, t.passes, t.shots, t.skin, a.date from treatments t join appts a on a.id = t.appt where t.patient = ? and a.service = ? and a.id <> ? and t.locked = 1 order by a.date desc, a.start desc", a.patient, a.service, a.id) ?? null) : null,
      team: chart ? await c.db.all<{ id: number; name: string }>("select id, name from users where active = 1 and role in ('owner','doctor','staff') order by id") : [],
      used: chart ? await c.db.all<{ name: string; qty: number }>("select i.name, -sum(m.qty) as qty from moves m join items i on i.id = m.item where m.ref = ? group by i.id", `visit-${a.id}`) : [],
      uses: chart ? uses : [], prep: (can(c, "session") || can(c, "clinical")) && !await tenantDoctor(c.db, a.doctor) ? uses.map(({ name, qty }) => ({ name, qty, warn: warn(name) })) : [],
      firstVisit: chart && !await c.db.get("select 1 from appts where patient = ? and status = 'done' and id <> ? and (date < ? or (date = ? and start < ?))", a.patient, a.id, a.date, a.date, a.start),
      asked: chart && p.asked ? { at: p.asked, by: p.asked_by ? await doctorName(c.db, p.asked_by) : "" } : null,
    };
  }),
};

export const visitActs = {
  /** Treatment staff write down the session. The doctor checks it and finishes. */
  "session.log": door("session", async (c, i) => {
    const a = await visit(c, int(i, "id")), r = await readRecord(c, i), p = await patient(c, a.patient);
    if (!(await service(c.db, a.service)).treatment) no("This visit is not a treatment.");
    if (a.status !== "inroom") no("Start the visit first.");
    gap(r);
    const sv = await service(c.db, a.service), checked = await tenantDoctor(c.db, a.doctor) ? "" : await careful(c, a, sv.uses, i);
    await save(c, a, r, false);
    await reacted(c, a, r, sv.name);
    await log(c, "session", `Logged the session of ${p.name}${checked}`, p.id);
    return { say: `Session saved. ${await doctorName(c.db, a.doctor)} finishes the visit` };
  }),
  "session.use": door("session", async (c, i) => {
    const a = await visit(c, int(i, "id")), p = await patient(c, a.patient), qty = int(i, "qty", "Choose how many.");
    if (a.status !== "inroom") no("Start the visit first.");
    const item = await c.db.get<{ id: number; name: string; kind: string }>("select * from items where id = ?", int(i, "item", "Choose an item.")) ?? no("Choose an item.");
    if (item.kind !== "Consumable") no("Only consumables are used in a session.");
    await take(c, item.id, qty, "use", `Used for ${p.name}`, `visit-${a.id}`);
    await log(c, "use", `Used ${qty} × ${item.name} for ${p.name}`, p.id);
    return { say: `${qty} × ${item.name} taken from stock` };
  }),
  "visit.finish": door("clinical", async (c, i) => {
    const a = await visit(c, int(i, "id")), sv = await service(c.db, a.service), name = (await c.db.get<{ name: string }>("select name from patients where id = ?", a.patient))?.name ?? "";
    if (!await treats(c, a)) no(`Only ${await doctorName(c.db, a.doctor)} can finish this visit.`, 403);
    if (a.status === "done") no("This session is already finished. Nothing was deducted again.");
    if (a.status !== "inroom") no("Start the visit first.");
    const r = await readRecord(c, i), how = await plan(c, a);
    if (sv.treatment) gap(r);
    const checked = how.kind === "tenant" ? "" : await careful(c, a, sv.uses, i);
    if (sv.treatment) { await save(c, a, r, true); await reacted(c, a, r, sv.name); }
    // The usual consumables, unless staff already took them for this visit.
    if (how.kind !== "tenant") for (const u of sv.uses) {
      const had = (await c.db.get<{ n: number }>("select coalesce(-sum(qty), 0) n from moves where ref = ? and item = ?", `visit-${a.id}`, u.item))?.n ?? 0;
      if (u.qty > had) await take(c, u.item, u.qty - had, "use", `Used for ${name}`, `visit-${a.id}`);
    }
    let say = `${name} is done`, invoice: string | null = null;
    if (how.kind === "pack" && how.pack) {
      await c.db.run("insert into pack_uses (pack, appt, at) values (?, ?, ?)", how.pack.id, a.id, c.now.at);
      await packUsed(c.db, how.pack.id);
      say += `. ${plural(how.pack.total - how.pack.used - 1, "session")} left in the package`;
    } else if (how.kind === "member" && how.member) {
      await c.db.run("insert into member_uses (member, appt, service, date) values (?, ?, ?, ?)", how.member.id, a.id, a.service, a.date);
      say += `. Included in the ${how.member.name} membership`;
    } else if (how.kind === "bill") {
      const off = how.member?.discount ?? 0, line: NewLine = { kind: "service", ref: sv.id, label: sv.name, qty: 1, paise: sv.paise, discount: Math.round((sv.paise * off) / 100), gst: sv.gst };
      invoice = await bill(c, a.patient, [line]);
      say += can(c, "money") ? `. The bill for ${inr(sv.paise - line.discount)} is ready` : ". Reception has the bill";
    }
    await c.db.run("update appts set status = 'done', note = ?, by = ?, invoice = ? where id = ?", str(i, "note", 2000), c.me.id, invoice, a.id);
    if (sv.treatment && how.kind !== "tenant") for (const k of [7, 30]) await c.db.run("insert into follows (patient, why, date) values (?, ?, ?)", a.patient, `${k} days after ${sv.name}`, addDays(a.date, k));
    // One session of the doctor's plan is done. The others become the next plan.
    const left = ((await c.db.get<{ sessions: number }>("select sessions from nexts where booked = ? and service = ? and status = 'booked' order by id desc", a.id, sv.id))?.sessions ?? 1) - 1, next = sv.treatment && r.next && r.next > c.now.date ? r.next : null;
    if (next || left > 0) await followUp(c, { patient: a.patient, appt: a.id, service: sv.id, sessions: Math.max(1, left), date: next, today: false }, left > 0 ? `Book the next ${sv.name}, ${plural(left, "session")} left` : `Book the next ${sv.name}`, `visit-${a.id}`, false);
    await log(c, "finish", `Finished ${name}, ${sv.name}${a.doctor === c.me.id ? "" : ` for ${await doctorName(c.db, a.doctor)}`}${checked}`, a.patient);
    return { say, invoice: can(c, "money") ? invoice : null };
  }),
  /** Gives a session back. The first deduction stays in the record. */
  "session.reverse": door("owner", async (c, i) => {
    const a = await visit(c, int(i, "id")), why = need(i, "why", "Give a reason first.", 3);
    const u = await c.db.get<{ id: number; pack: number }>("select id, pack from pack_uses where appt = ? and reversed is null", a.id) ?? no("No package session was used here.");
    await c.db.run("update pack_uses set reversed = ? where id = ?", `${c.now.at} ${c.me.name}: ${why}`, u.id);
    await packUsed(c.db, u.pack);
    await attach(c.db, a.patient, c.now.date);
    await log(c, "reverse", `Gave back a package session: ${why}`, a.patient);
    return { say: "The session is back in the package" };
  }),
};

// ---------- consent and photos ----------
export const KIND: Record<string, string> = { treatment: "Treatment", photo: "Photos for care", marketing: "Photos in promotion", offers: "Offers by message" };
const kinds = ["treatment", "photo", "marketing", "offers"] as const;
const textFor = async (db: Db, kind: string, sv: Id | null) =>
  await db.get<{ id: number; version: number; body: string }>("select id, version, body from consent_texts where kind = ? and active = 1 and (service = ? or service is null) order by service is null, version desc", kind, sv) ?? no("There is no consent text for this yet. The owner adds it in Settings.");
/** Consent for offers is contact work, so reception may record it. The others belong to the medical record. */
async function consentPatient(c: Ctx, id: Id, kind: string) {
  if (kind === "offers") return await patient(c, id);
  if (!can(c, "clinical")) no("Your login cannot do this.", 403);
  return await record(c, id);
}
export const consentGets = {
  consentText: door("patients", async (c, i) => {
    const kind = pick(i, "kind", kinds, "Choose what the consent is for."), sv = opt(i, "service"), p = await consentPatient(c, int(i, "patient"), kind), age = years(p, c.now.date);
    return { ...await textFor(c.db, kind, sv), kind, service: sv, what: sv ? (await service(c.db, sv)).name : KIND[kind] ?? "", patient: p.name, minor: age !== null && age < 18, signer: age !== null && age < 18 ? String(p["guardian"] ?? "") : p.name };
  }),
  photo: door("clinical", async (c, i) => {
    const f = await c.db.get<{ patient: number; data: string }>("select patient, data from photos where id = ? and removed is null", int(i, "id")) ?? no("That photo was not found.", 404);
    const p = await patient(c, f.patient);
    if (!await reads(c, p)) no("That photo was not found.", 404);
    return { data: f.data };
  }),
};
export function years(p: Record<string, unknown>, today: string): number | null {
  if (isDate(p["dob"])) { const [a, b] = [p["dob"], today]; return Number(b.slice(0, 4)) - Number(a.slice(0, 4)) - (b.slice(5) < a.slice(5) ? 1 : 0); }
  return typeof p["age"] === "number" ? p["age"] + (isDate(p["age_on"]) ? Math.floor(daysFrom(p["age_on"], today) / 365.25) : 0) : null;
}
export const has = async (db: Db, p: Id, kind: string): Promise<boolean> => await db.get("select 1 from consents where patient = ? and kind = ? and withdrawn is null", p, kind) !== undefined;

export const consentActs = {
  "consent.sign": door("patients", async (c, i) => {
    const kind = pick(i, "kind", kinds, "Choose what the consent is for."), sv = kind === "treatment" ? int(i, "service", "Choose the treatment.") : null, p = await consentPatient(c, int(i, "patient"), kind);
    if (kind === "treatment" && sv && !(await service(c.db, sv)).treatment) no("This visit needs no signed form.");
    const t = await textFor(c.db, kind, sv), signer = need(i, "signer", "Write who signed.", 3), age = years(p, c.now.date), sig = str(i, "signature", 60_000);
    if (!/^M[\d ML.]{20,}$/.test(sig)) no("Ask for a signature first.");
    if (age !== null && age < 18 && signer.toLowerCase() === p.name.toLowerCase()) no("Under 18: the guardian signs.");
    if (await c.db.get("select 1 from consents where patient = ? and kind = ? and service is not distinct from ? and withdrawn is null", p.id, kind, sv)) no("This consent is already on file.");
    await c.db.run("insert into consents (patient, kind, service, text, signer, signature, at, by) values (?,?,?,?,?,?,?,?)", p.id, kind, sv, t.id, signer, sig, c.now.at, c.me.id);
    const what = sv ? (await service(c.db, sv)).name : (KIND[kind] ?? "").toLowerCase();
    await log(c, "consent", `Consent of ${p.name} for ${what}, signed by ${signer}, text version ${t.version}`, p.id);
    return { say: `Consent for ${what} is on file` };
  }),
  "consent.withdraw": door("patients", async (c, i) => {
    const s = await c.db.get<{ patient: number; kind: string; withdrawn: string | null }>("select * from consents where id = ?", int(i, "id")) ?? no("That consent was not found.", 404);
    const p = await consentPatient(c, s.patient, s.kind);
    if (s.withdrawn) no("This consent is already withdrawn.");
    await c.db.run("update consents set withdrawn = ?, withdrawn_by = ? where id = ?", c.now.at, c.me.id, int(i, "id"));
    await log(c, "consent", `Consent withdrawn: ${KIND[s.kind]}`, p.id);
    return { say: "The consent is withdrawn" };
  }),
  "photo.add": door("clinical", async (c, i) => {
    const p = await record(c, int(i, "patient"));
    if (!await has(c.db, p.id, "photo")) no(`${p.name} has not signed the consent for photos.`);
    const data = typeof i["data"] === "string" ? i["data"] : "";
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data)) no("Choose a photo.");
    if (data.length > 6_000_000) no("This photo is too large.");
    await c.db.run("insert into photos (patient, date, area, angle, stage, data, by) values (?,?,?,?,?,?,?)", p.id, isDate(i["date"]) ? i["date"] : c.now.date, need(i, "area", "Write the body area.", 2), need(i, "angle", "Choose the angle."), pick(i, "stage", ["Before", "After"], "Choose before or after."), data, c.me.id);
    await log(c, "photo", `Added a photo of ${p.name}`, p.id);
    return { say: "Photo saved" };
  }),
  "photo.remove": door("clinical", async (c, i) => {
    const f = await c.db.get<{ patient: number }>("select patient from photos where id = ? and removed is null", int(i, "id")) ?? no("That photo was not found.", 404);
    const p = await record(c, f.patient), why = need(i, "why", "Give a reason first.", 3);
    await c.db.run("update photos set removed = ?, data = '' where id = ?", `${c.now.at} ${c.me.name}: ${why}`, int(i, "id"));
    await log(c, "photo", `Removed a photo of ${p.name}: ${why}`, p.id);
    return { say: "The photo is removed" };
  }),
};
export { settings, yes };
