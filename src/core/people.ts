import { can, type Ctx, doctorName, doctors, door, hush, log, patient, patientSql, type PRow, reads, record, seesAllergies, settings, signature, tenantDoctor, undoable, writes } from "./access";
import { addDays, date, day, digits, dmy, type Id, type In, inr, int, isDate, list, need, no, opt, pick, plural, str, strs, yes } from "./kit";
import { cards, services, STATUS } from "./diary";
import { endYes, quiet, raise } from "./asks";
import { type CallKind, call, dropPlan, followUp, ONE_DUE, openDay, type Slip, slip, uncall } from "./flow";
import { advance, bills } from "./bills";
import { allergyIn, items } from "./stock";
import { KIND, member, packs, withoutPrice, years } from "./visits";

// Patients, their story, prescriptions, follow-up calls and enquiries.

/** What one person may read about a patient. A hidden field is left out, not blanked on the screen. */
async function show(c: Ctx, p: PRow) {
  const chart = await reads(c, p), contact = can(c, "patients");
  return {
    id: p.id, no: p.no, name: p.name, gender: p["gender"] as string, age: years(p, c.now.date), active: p.active === 1, since: p["since"] as string,
    tenant: p.tenant === null ? null : await doctorName(c.db, p.tenant), writes: writes(c, p), chart,
    allergies: await seesAllergies(c, p) ? list<string>(p.allergies) : [],
    ...(contact ? { mobile: p.mobile, alt: p["alt"] as string, dob: p["dob"] as string | null, address: p["address"] as string, job: p["job"] as string, employer: p["employer"] as string, source: p["source"] as string, referrer: p["referrer"] as string, guardian: p["guardian"] as string, guardianOk: p["guardian_ok"] as string | null, notice: p["notice"] as string | null } : {}),
    ...(chart ? { history: p["history"] as string, concern: p["concern"] as string, asked: p["asked"] ? { at: p["asked"] as string, by: p["asked_by"] ? await doctorName(c.db, p["asked_by"] as number) : "" } : null } : {}),
  };
}
/** Whoever reads a file stands in the record, once per person and day. */
async function opened(c: Ctx, p: PRow): Promise<void> {
  const seen = async (db: Ctx["db"]) => await db.get("select 1 from audit where who = ? and patient = ? and act = 'open' and at >= ?", c.me.id, p.id, c.now.date) !== undefined;
  if (!await seen(c.db)) await c.db.tx(async (db) => { if (!await seen(db)) await log({ ...c, db }, "open", `Opened the file of ${p.name}`, p.id); });
}
export interface Moment { key: string; date: string; time: number; kind: "visit" | "bill" | "rx" | "package" | "consent" | "photo"; title: string; detail: string; id: number | string }

const FIRST = "order by case when a.status = 'inroom' then 0 else 1 end, a.start, a.id limit 1";
/** Calls about money are for those who take it. */
const MONEY_CALLS: CallKind[] = ["due", "pack", "member"], callSql = (c: Ctx): string => (can(c, "money") ? "true" : "f.kind not in ('due','pack','member')");
const dueWhy = async (c: Ctx, f: { patient: number; kind: CallKind; why: string }): Promise<string> => { const n = f.kind === "due" ? (await c.db.get<{ n: number }>("select count(*) n from follows where patient = ? and kind = 'due' and done is null", f.patient))?.n ?? 0 : 0; return n > 1 ? `${n} bills are not paid yet` : f.why; };
export const peopleGets = {
  patients: door("patients", async (c, i) => {
    const q = str(i, "q", 80), d = digits(q), today = c.now.date, off = yes(i, "all") ? "true" : "p.active = 1";
    const rows = await c.db.all<PRow & { due: number; here: string | null; tone: string | null }>(`select * from (select p.*, (select a.status from appts a where a.patient = p.id and a.date = ? and a.status in ('arrived','inroom') ${FIRST}) as here,
      (select d.tone from appts a join doctors d on d.id = a.doctor where a.patient = p.id and a.date = ? and a.status in ('arrived','inroom') ${FIRST}) as tone from patients p
      where ${patientSql(c)} and ${off} and p.erased is null and (? = '' or lower(p.name) like ? or lower(p.no) like ? or (length(?) > 1 and replace(p.mobile, ' ', '') like ?))) p
      order by here is null, (' ' || lower(p.name)) not like ?, p.name limit ?`, today, today, q, `%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`, d, `%${d}%`, `% ${q.toLowerCase()}%`, Math.min(200, opt(i, "limit") ?? 60));
    const money = can(c, "money"), dues = money ? new Map((await bills(c, "due > 0")).reduce((m, b) => m.set(b.patient, (m.get(b.patient) ?? 0) + b.due), new Map<number, number>())) : new Map<number, number>();
    const n = (await c.db.get<{ n: number }>(`select count(*) n from patients p where ${patientSql(c)} and p.active = 1 and p.erased is null`))?.n ?? 0;
    return { n, list: await Promise.all(rows.map(async (p) => ({ id: p.id, no: p.no, name: p.name, mobile: p.mobile, concern: await reads(c, p) ? (p["concern"] as string) : "", active: p.active === 1, tenant: p.tenant !== null && c.me.role !== "tenant", here: p.here, tone: p.tone ?? "", due: dues.get(p.id) ?? 0, flag: await seesAllergies(c, p) && p.allergies !== "[]" }))) };
  }),
  patient: door("patients", async (c, i) => {
    const p = await patient(c, int(i, "id"));
    await opened(c, p);
    const v = await show(c, p), money = can(c, "money"), m: Moment[] = [];
    for (const a of await cards(c, "a.patient = ?", p.id)) {
      const row = v.chart ? await c.db.get<{ note: string; by: number | null; skin: string | null; adverse: string | null; area: string | null }>("select a.note, a.by, t.skin, t.adverse, t.area from appts a left join treatments t on t.appt = a.id where a.id = ?", a.id) : undefined;
      const said = row && a.status === "done" ? [row.area, row.skin, row.adverse, row.note, row.by && row.by !== a.doctor ? `Recorded by ${(await c.db.get<{ name: string }>("select name from users where id = ?", row.by))?.name}` : ""] : [p.tenant !== null && c.me.role === "owner" && a.status === "done" && !v.chart ? "Notes stay with the tenant doctor" : ""];
      m.push({ key: `a${a.id}`, id: a.id, date: a.date, time: a.start, kind: "visit", title: a.what, detail: [STATUS[a.status], a.short, a.why, ...said].filter(Boolean).join(". ") });
    }
    if (v.chart) {
      for (const x of await c.db.all<{ id: number; at: string; lines: string; version: number; replaced: number | null; doctor: number }>("select * from rx where patient = ?", p.id)) m.push({ key: `x${x.id}`, id: x.id, date: x.at.slice(0, 10), time: hm(x.at), kind: "rx", title: `Prescription${x.version > 1 ? `, version ${x.version}` : ""}${x.replaced ? " (replaced)" : ""}`, detail: `${list<{ name: string }>(x.lines).map((l) => l.name).join(", ")}. ${await doctorName(c.db, x.doctor)}` });
    }
    const consents = (await c.db.all<{ id: number; kind: string; what: string | null; signer: string; signature: string; at: string; version: number | null; body: string | null; withdrawn: string | null; who: string }>(`select s.id, s.kind, v.name as what, s.signer, s.signature, s.at, t.version, t.body, s.withdrawn, u.name as who from consents s left join services v on v.id = s.service left join consent_texts t on t.id = s.text join users u on u.id = s.by where s.patient = ? order by s.id desc`, p.id))
      .filter((s) => v.chart || s.kind === "offers").map((s) => ({ ...s, title: s.what ?? KIND[s.kind] ?? "" }));
    for (const s of consents) m.push({ key: `s${s.id}`, id: s.id, date: s.at.slice(0, 10), time: hm(s.at), kind: "consent", title: `Consent, ${s.title}`, detail: s.withdrawn ? `Withdrawn on ${dmy(s.withdrawn)}` : `Signed by ${s.signer}` });
    const photos = v.chart ? await c.db.all<{ id: number; date: string; area: string; angle: string; stage: string }>("select id, date, area, angle, stage from photos where patient = ? and removed is null order by date, id", p.id) : [];
    for (const f of photos) m.push({ key: `f${f.id}`, id: f.id, date: f.date, time: 1300, kind: "photo", title: `${f.stage} photo`, detail: `${f.area}, ${f.angle.toLowerCase()}` });
    const mine = money ? await bills(c, "patient = ? order by n desc", p.id) : [];
    for (const b of mine) m.push({ key: b.id, id: b.id, date: b.date, time: 1200, kind: await c.db.get("select 1 from packs where invoice = ?", b.id) ? "package" : "bill", title: `${b.id}, ${b.what}`, detail: b.cancelled ? `Cancelled: ${b.reason}` : b.due > 0 ? `${inr(b.total - b.credit)}, ${inr(b.due)} due` : `${inr(b.total - b.credit)}, paid` });
    const mem = c.me.role === "tenant" ? undefined : await member(c.db, p.id, c.now.date);
    return {
      ...v, story: m.sort((a, b) => b.date.localeCompare(a.date) || b.time - a.time), consents, photos, photoOk: consents.some((s) => s.kind === "photo" && !s.withdrawn),
      packs: c.me.role === "tenant" ? [] : (await packs(c.db, p.id)).map((k) => withoutPrice(c, k)), member: mem ? { name: mem.name, to: mem.paid_to } : null,
      bills: mine, due: mine.reduce((t, b) => t + b.due, 0), advance: money ? await advance(c, p.id) : 0,
      // What the doctors planned and nobody has booked yet, and the words that the check of sales and prescriptions knows.
      plans: v.chart ? (await Promise.all((await c.db.all<{ id: number }>("select id from nexts where patient = ? and status = 'open' order by id desc", p.id)).map((n) => slip(c.db, n.id)))).filter((n) => n !== null) : [],
      ...(v.writes ? { allergens: [...new Set((await items(c, "active = 1")).flatMap((x) => x.contains))].sort() } : {}),
      calls: await c.db.all<{ id: number; why: string; date: string }>(`select f.id, f.why, f.date from follows f where f.patient = ? and f.done is null and ${callSql(c)} and ${ONE_DUE} order by f.date`, p.id),
      log: can(c, "owner") ? (await c.db.all<{ id: number; at: string; who: string; act: string; what: string }>("select a.id, a.at, coalesce(u.name, 'Outside the clinic') as who, a.act, a.what from audit a left join users u on u.id = a.who where a.patient = ? order by a.id desc limit 12", p.id)).map(({ act, ...l }) => ({ ...l, what: v.chart ? l.what : hush(act, l.what) })) : [],
    };
  }),
  rx: door("rx", async (c, i) => {
    const x = await rxRow(c, int(i, "id")), p = await patient(c, x.patient), s = await settings(c.db);
    return { ...x, lines: list<RxLine>(x.lines), name: p.name, no: p.no, age: years(p, c.now.date), gender: p["gender"] as string, allergies: list<string>(p.allergies), signed: await signature(c.db, x.doctor), mine: x.doctor === c.me.id && !x.replaced, clinic: { name: s.clinic, address: s.address, phone: s.phone } };
  }),
  /** What the prescription form needs: medicines this doctor may use, templates and the last prescription. */
  rxStart: door("rx", async (c, i) => {
    const p = await record(c, int(i, "patient")), me = (await doctors(c.db)).find((d) => d.id === c.me.id) ?? no("Only a doctor can write a prescription.", 403);
    const last = await c.db.get<{ id: number; lines: string; advice: string }>("select id, lines, advice from rx where patient = ? and replaced is null order by id desc", p.id);
    return {
      name: p.name, allergies: list<string>(p.allergies), signed: await signature(c.db, me.id), ready: Boolean(me.reg && me.qual), homeo: me.system === "homeopathy",
      asked: p["asked"] ? { at: p["asked"] as string, by: p["asked_by"] ? await doctorName(c.db, p["asked_by"] as number) : "" } : null,
      items: (await items(c, `active = 1 and kind ${me.system === "homeopathy" ? "<> 'Consumable'" : "= 'Retail'"}`)).map((x) => ({ id: x.id, name: x.name, kind: x.kind, potency: x.potency, form: x.form, dose: x.dose, usable: x.usable, warn: allergyIn(p, x.contains) })),
      templates: (await c.db.all<{ id: number; name: string; advice: string; lines: string }>("select * from rx_templates where doctor = ? order by name", c.me.id)).map((t) => ({ ...t, lines: list<RxLine>(t.lines) })),
      last: last ? { id: last.id, advice: last.advice, lines: list<RxLine>(last.lines) } : null,
      visit: (await cards(c, "a.patient = ? and a.date = ? and a.status in ('arrived','inroom','done') and a.doctor = ?", p.id, c.now.date, c.me.id))[0]?.id ?? null,
    };
  }),
  calls: door("follow", async (c) => await c.db.all<{ id: number; patient: number; name: string; mobile: string; why: string; date: string; kind: CallKind; ref: string }>(`select f.id, f.patient, p.name, p.mobile, f.why, f.date, f.kind, f.ref from follows f join patients p on p.id = f.patient where f.done is null and f.date <= ? and p.active = 1 and ${patientSql(c)} and ${callSql(c)} and ${ONE_DUE} order by f.date, f.id`, c.now.date).then((l) => Promise.all(l.map(async (f) => ({ ...f, why: await dueWhy(c, f), ...await nextStep(c, f) }))))),
  leads: door("leads", async (c) => ({
    list: (await c.db.all<Lead & { knownId: number | null; knownName: string | null } & Record<string, never>>("select l.*, p.name as person, k.id as knownId, k.name as knownName from leads l left join patients p on p.id = l.patient left join patients k on k.id = (select min(o.id) from patients o where replace(o.mobile, ' ', '') = replace(l.mobile, ' ', '') and lower(o.name) = lower(l.name) and o.erased is null and o.tenant is null) order by l.status in ('converted','lost'), l.next is null, l.next, l.id desc limit 400")).map(({ knownId, knownName, ...l }) => ({ ...l, known: knownId !== null ? { id: knownId, name: knownName ?? "" } : null, offers: l["offers"] === 1, late: Boolean(l.next && l.next <= c.now.date && !["converted", "lost"].includes(l.status)) })),
    messages: (await c.db.all<{ id: number; name: string; body: string; promo: number }>("select * from messages order by name")).map((m) => ({ ...m, promo: m.promo === 1 })),
  })),
  /** People a message can go to. Offers go only to those who agreed. */
  audience: door("leads", async (c, i) => {
    const promo = yes(i, "promo");
    return [
      ...(await c.db.all<{ id: number; name: string; mobile: string }>(`select p.id, p.name, p.mobile from patients p where p.active = 1 and p.erased is null and p.tenant is null ${promo ? "and exists (select 1 from consents s where s.patient = p.id and s.kind = 'offers' and s.withdrawn is null)" : ""} order by lower(p.name)`)).map((p) => ({ ...p, key: `p${p.id}`, from: "Patient" })),
      ...(await c.db.all<{ id: number; name: string; mobile: string }>(`select id, name, mobile from leads where status not in ('converted','lost') ${promo ? "and offers = 1" : ""} order by lower(name)`)).map((p) => ({ ...p, key: `l${p.id}`, from: "Enquiry" })),
    ];
  }),
};
/** What a call leads to: a booking, a prescription or a bill, with the number that the next screen needs. */
async function nextStep(c: Ctx, f: { patient: number; kind: CallKind; ref: string }): Promise<{ todo: "book" | "rx" | "bill" | "none"; plan: Slip | null; appt: Id | null; rx: Id | null; bill: string | null }> {
  const none = { todo: "none" as const, plan: null, appt: null, rx: null, bill: null }, n = /^\d+$/.test(f.ref) ? Number(f.ref) : null;
  if (["book", "missed", "move", "cancelled", "pack"].includes(f.kind)) return { ...none, todo: "book", plan: f.kind === "book" && n && (can(c, "desk") || can(c, "clinical")) ? await slip(c.db, n) : null, appt: ["missed", "move", "cancelled"].includes(f.kind) ? n : null };
  if (f.kind === "rx" && n) return { ...none, todo: "rx", rx: n };
  return f.kind === "due" && f.ref && can(c, "money") ? { ...none, todo: "bill", bill: f.ref } : none;
}
export interface Lead { id: number; name: string; mobile: string; interest: string; source: string; status: string; next: string | null; note: string; patient: number | null; person: string | null; made: string; service: number | null; day: string | null; part: string; tries: number }
const hm = (at: string) => Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));
interface RxRow { id: number; patient: number; doctor: number; at: string; root: number | null; version: number; replaced: number | null; complaint: string; diagnosis: string; notes: string; advice: string; follow: string | null; lines: string; checked: string }
export interface RxLine { type: "homeo" | "product"; item: number | null; name: string; potency: string; form: string; dose: string; often: string; days: string }
async function rxRow(c: Ctx, id: Id): Promise<RxRow> {
  const x = await c.db.get<RxRow & Record<string, never>>("select * from rx where id = ?", id) ?? no("That prescription was not found.", 404), p = await patient(c, x.patient);
  return await reads(c, p) ? x : no("That prescription was not found.", 404);
}
function phone(i: In, k: string, say: string): string { const m = str(i, k, 20); return digits(m).length === 10 ? m : no(say); }

/** Checks the form of a patient. Under 18 needs a guardian and that person's agreement. */
async function form(c: Ctx, i: In, old?: PRow) {
  const dob = isDate(i["dob"]) ? i["dob"] : null, age = opt(i, "age"), s = await settings(c.db);
  const name = need(i, "name", "Type the full name.", 3), mobile = phone(i, "mobile", "A mobile number has 10 digits."), alt = str(i, "alt", 20);
  if (alt && digits(alt).length !== 10) no("The other mobile number needs 10 digits.");
  if (dob ? dob > c.now.date || dob < "1900-01-01" : age === null || age < 0 || age > 120) no("Type the age in years, or the date of birth.");
  const gender = pick(i, "gender", ["F", "M", "X"], "Choose a gender."), n = years({ dob, age, age_on: c.now.date }, c.now.date) ?? 0, guardian = str(i, "guardian", 120), agreed = yes(i, "agreed") || Boolean(old?.["guardian_ok"]);
  if (n < 18 && guardian.length < 3) no("Under 18: type the guardian's name.");
  if (n < 18 && !agreed) no("Under 18: the guardian must agree first.");
  if (!old && !yes(i, "notice")) no("Give the privacy notice first.");
  return {
    name, mobile, alt, dob, age: dob ? null : age, age_on: dob ? null : old && old["age"] === age ? (old["age_on"] as string) : c.now.date, gender, address: str(i, "address", 300), job: str(i, "job", 80), employer: str(i, "employer", 80),
    source: pick(i, "source", s.sources, "Choose how they heard of you."), referrer: str(i, "referrer", 120), guardian: n < 18 ? guardian : "", guardian_ok: n < 18 ? ((old?.["guardian_ok"] as string | null) ?? c.now.at) : null,
  };
}
const medical = (i: In) => ({ allergies: JSON.stringify(strs(i, "allergies")), history: str(i, "history", 4000), concern: str(i, "concern", 300) });
export async function addPatient(c: Ctx, i: In, tenant: number | null): Promise<{ id: Id; name: string }> {
  const n = ((await c.db.get<{ n: number }>("select coalesce(max(id), 0) n from patients"))?.n ?? 0) + 1, f = { ...await form(c, i), ...(can(c, "clinical") ? medical(i) : {}), no: `SS-${String(n).padStart(4, "0")}`, notice: c.now.at, since: c.now.date, tenant };
  const keys = Object.keys(f) as (keyof typeof f)[];
  const id = await c.db.run(`insert into patients (${keys.join(", ")}) values (${keys.map(() => "?").join(",")})`, ...keys.map((k) => f[k] ?? null));
  await log(c, "patient", `Added ${f.name}`, id);
  return { id, name: f.name };
}

export const peopleActs = {
  "patient.add": door("edit", async (c, i) => {
    let tenant: number | null = c.me.role === "tenant" ? c.me.id : null;
    const t = opt(i, "tenant");
    if (t && c.me.role !== "tenant" && c.me.role !== "doctor") tenant = await tenantDoctor(c.db, t) ? t : no("Choose the tenant doctor.");
    const r = await addPatient(c, i, tenant);
    return { say: `${r.name} is added`, id: r.id };
  }),
  "patient.edit": door("edit", async (c, i) => {
    const p = await patient(c, int(i, "id")), f = { ...await form(c, i, p), ...(writes(c, p) ? medical(i) : {}) } as Record<string, string | number | null>, keys = Object.keys(f);
    const changed = keys.filter((k) => (f[k] ?? null) !== (p[k] ?? null) && k !== "age_on");
    if (!changed.length) return { say: "Nothing changed" };
    await c.db.run(`update patients set ${keys.map((k) => `${k} = ?`).join(", ")} where id = ?`, ...keys.map((k) => f[k] ?? null), p.id);
    if (changed.includes("allergies")) await endYes(c.db, p.id);
    await log(c, "patient", `Corrected ${p.name}: ${changed.map((k) => ({ job: "occupation", alt: "other mobile", age: "age", dob: "date of birth", guardian_ok: "guardian consent" })[k] ?? k).join(", ")}`, p.id);
    return { say: `${String(f["name"])} is saved` };
  }),
  "patient.active": door("edit", async (c, i) => {
    const p = await patient(c, int(i, "id")), on = yes(i, "on");
    if (!on && await c.db.get("select 1 from appts where patient = ? and status in ('booked','confirmed','arrived','inroom')", p.id)) no(`${p.name} still has an open visit. Cancel it first.`);
    await c.db.run("update patients set active = ? where id = ?", on ? 1 : 0, p.id);
    await log(c, "patient", `${on ? "Opened" : "Closed"} the file of ${p.name}`, p.id);
    return { say: on ? `${p.name} is active again` : `${p.name} is hidden from daily lists` };
  }),
  /** Reading the file writes this down by itself. Older screens still call this. */
  "patient.opened": door("patients", async (c, i) => { await patient(c, int(i, "id")); return { say: "" }; }),
  "rx.make": door("rx", async (c, i) => {
    const p = await record(c, int(i, "patient")), me = (await doctors(c.db)).find((d) => d.id === c.me.id) ?? no("Only a doctor can write a prescription.", 403);
    if (!me.reg || !me.qual) no("Your degree and registration number are missing. The owner adds them in Team.");
    const fix = opt(i, "fix"), old = fix ? await rxRow(c, fix) : null, lines: RxLine[] = [], warn: string[] = [];
    if (old && (old.patient !== p.id || old.replaced)) no("That prescription was corrected already.");
    if (old && old.doctor !== c.me.id) no(`Only ${await doctorName(c.db, old.doctor)} can correct this prescription.`, 403);
    for (const l of (Array.isArray(i["lines"]) ? (i["lines"] as In[]) : []).slice(0, 20)) {
      const it = opt(l, "item") ? (await items(c, `id = ${int(l, "item")}`))[0] : undefined, name = need(l, "name", "Write the name of each medicine.", 2), homeo = it ? it.kind === "Medicine" : l["type"] === "homeo";
      if (homeo && me.system !== "homeopathy") no(`${name} is a homeopathic medicine. Only a registered homeopath can prescribe it.`);
      if (it) warn.push(...allergyIn(p, it.contains).map((x) => `${it.name} contains ${x.toLowerCase()}. ${p.name} is allergic to it.`));
      lines.push({ type: homeo ? "homeo" : "product", item: it?.id ?? null, name, potency: str(l, "potency", 20), form: str(l, "form", 40), dose: need(l, "dose", `Write how to use ${name}.`), often: str(l, "often", 80), days: str(l, "days", 40) });
    }
    if (!lines.length) no("Add at least one medicine or product.");
    if (warn[0] && !yes(i, "checked")) no(warn[0]);
    const follow = isDate(i["follow"]) && i["follow"] > c.now.date ? i["follow"] : null, appt = (await cards(c, "a.patient = ? and a.date = ? and a.doctor = ? and a.status in ('arrived','inroom','done')", p.id, c.now.date, c.me.id))[0]?.id ?? null;
    const id = await c.db.run("insert into rx (patient, doctor, appt, at, root, version, complaint, diagnosis, notes, advice, follow, lines, checked) values (?,?,?,?,?,?,?,?,?,?,?,?,?)", p.id, c.me.id, appt, c.now.at, old ? (old.root ?? old.id) : null, old ? old.version + 1 : 1, str(i, "complaint", 1000), str(i, "diagnosis", 500), str(i, "notes", 2000), str(i, "advice", 2000), follow, JSON.stringify(lines), warn.join(" "));
    if (old) await c.db.run("update rx set replaced = ? where id = ?", id, old.id);
    const root = old ? (old.root ?? old.id) : id;
    let again = false;
    // A corrected prescription replaces the follow-up of the one before, unless that visit is booked for the same day.
    if (old) {
      await uncall(c.db, "book", `rx-${root}`); await uncall(c.db, "rx", String(old.id));
      const was = old.follow ? await c.db.get<{ id: number; status: string }>("select n.id, n.status from nexts n join services s on s.id = n.service where n.patient = ? and n.by = ? and n.date = ? and s.treatment = 0 and n.status <> 'dropped' order by n.id desc", p.id, c.me.id, old.follow) : undefined;
      if (was?.status === "open") await dropPlan(c.db, was.id);
      again = was?.status === "booked" && old.follow === follow;
      if (p.tenant === null) await call(c.db, p.id, "rx", "Has a corrected prescription", c.now.date, String(id));
    }
    if (follow && !again) {
      const all = await services(c.db), mine = appt ? await c.db.get<{ service: number }>("select service from appts where id = ?", appt) : undefined, sv = all.find((s) => s.id === mine?.service && !s.treatment) ?? all.find((s) => s.active && !s.treatment && me.does.includes(s.id));
      if (sv) await followUp(c, { patient: p.id, appt, service: sv.id, sessions: 1, date: follow, today: false }, "Follow-up visit is due. Book it", `rx-${root}`, true);
      else await call(c.db, p.id, "book", "Follow-up visit is due. Book it", addDays(follow, -2) > c.now.date ? addDays(follow, -2) : follow, `rx-${root}`);
    }
    await log(c, "rx", `${old ? `Corrected a prescription for ${p.name}, version ${old.version + 1}` : `Finalised a prescription for ${p.name}`}${warn.length ? ", allergy checked" : ""}`, p.id);
    return { say: `The prescription for ${p.name} is final and locked`, id };
  }),
  "template.save": door("rx", async (c, i) => {
    const name = need(i, "name", "Name the template.", 2), lines = Array.isArray(i["lines"]) ? i["lines"] : [];
    if (!lines.length) no("Add at least one medicine or product.");
    await c.db.run("delete from rx_templates where doctor = ? and name = ?", c.me.id, name);
    await c.db.run("insert into rx_templates (doctor, name, advice, lines) values (?,?,?,?)", c.me.id, name, str(i, "advice", 2000), JSON.stringify(lines).slice(0, 20_000));
    await log(c, "template", `Saved the prescription template ${name}`);
    return { say: `Template ${name} is saved` };
  }),
  "template.drop": door("rx", async (c, i) => {
    const t = await c.db.get<{ id: number; name: string }>("select id, name from rx_templates where id = ? and doctor = ?", int(i, "id"), c.me.id) ?? no("That template was not found.", 404);
    await c.db.run("delete from rx_templates where id = ?", t.id);
    await log(c, "template", `Removed the prescription template ${t.name}`);
    return { say: "The template is gone" };
  }),
  "call.done": door("follow", async (c, i) => {
    const f = await c.db.get<{ id: number; patient: number; why: string; done: string | null; kind: CallKind; ref: string }>("select * from follows where id = ?", int(i, "id")) ?? no("That call was not found.", 404), p = await patient(c, f.patient);
    if (f.done || (MONEY_CALLS.includes(f.kind) && !can(c, "money"))) no("This call is done already.");
    // Nobody answered: the call stays on the list for the next day that the clinic is open.
    if (i["result"] === "none") return await undoable(c, "follows", f.id, `${p.name} did not answer. The call comes back tomorrow`, async () => { await c.db.run("update follows set date = ?, result = 'none' where id = ?", await openDay(c.db, c.now.date), f.id); await log(c, "call", `No answer from ${p.name}`, p.id); });
    const result = i["result"] ? pick(i, "result", ["fine", "book", "problem"], "Choose how the call ended.") : "", note = result === "problem" ? need(i, "note", "Write what the problem is.", 3).slice(0, 1000) : str(i, "note", 1000);
    // The doctor who saw this patient last hears about a problem. Nobody asks themself.
    const last = result === "problem" ? await c.db.get<{ id: number; doctor: number }>("select a.id, a.doctor from appts a join users u on u.id = a.doctor where a.patient = ? and a.status = 'done' and u.active = 1 order by a.date desc, coalesce(a.began, a.start) desc, a.id desc", p.id) : undefined, to = p.tenant ?? last?.doctor ?? null;
    const say = result === "problem" ? (to === c.me.id ? `The problem of ${p.name} is written down` : `${to ? await doctorName(c.db, to) : "The owner"} hears about the problem of ${p.name}`) : `Call to ${p.name} is done`;
    return await undoable(c, "follows", f.id, say, async () => {
      await c.db.run("update follows set done = ?, by = ?, result = ?, note = ? where id = ? or (patient = ? and kind = 'due' and done is null and ? = 'due')", c.now.at, c.me.id, result, note, f.id, p.id, f.kind);
      if (f.kind === "move" && f.ref) await c.db.run("update appts set wants = '' where id = ?", Number(f.ref));
      if (result === "problem" && to !== c.me.id) await raise(c.db, c.now, { kind: "problem", by: c.me.id, ...(to ? { to } : { role: "owner" }), say: note, patient: p.id, appt: last?.id ?? null, ref: String(f.id) });
      await log(c, "call", `Called ${p.name}: ${f.why}`, p.id);
    });
  }),
  "call.add": door("follow", async (c, i) => {
    const p = await patient(c, int(i, "patient", "Choose a patient.")), on = date(i, "date"), why = need(i, "why", "Write what to call about.", 3);
    await quiet(c, why, p.id);
    await c.db.run("insert into follows (patient, why, date, kind) values (?,?,?,'own')", p.id, why, on);
    await log(c, "callAdd", `Added a call to ${p.name} for ${dmy(on)}`, p.id);
    return { say: `${p.name} is on the call list for ${dmy(on)}` };
  }),
  "lead.save": door("leads", async (c, i) => {
    const id = opt(i, "id"), f = [need(i, "name", "Type the name.", 2), phone(i, "mobile", "A mobile number has 10 digits."), str(i, "interest", 200), pick(i, "source", (await settings(c.db)).sources, "Choose where they came from."), isDate(i["next"]) ? i["next"] : null, str(i, "note", 1000), yes(i, "offers") ? 1 : 0] as const;
    if (id === null) { const n = await c.db.run("insert into leads (name, mobile, interest, source, next, note, offers, status, made, by) values (?,?,?,?,?,?,?,'new',?,?)", ...f, c.now.at, c.me.id); await log(c, "lead", `Added the enquiry of ${f[0]}`); return { say: `${f[0]} is added`, id: n }; }
    await c.db.run("update leads set name=?, mobile=?, interest=?, source=?, next=?, note=?, offers=? where id=?", ...f, id);
    await log(c, "lead", `Changed the enquiry of ${f[0]}`);
    return { say: `${f[0]} is saved`, id };
  }),
  "lead.status": door("leads", async (c, i) => {
    const l = await lead(c, i), to = pick(i, "status", ["new", "contacted", "booked", "visited", "lost"], "Choose a step.");
    if (l.status === "converted") no("This person is a patient already.");
    return await undoable(c, "leads", l.id, `${l.name}: ${to}`, async () => { await c.db.run("update leads set status = ?, next = ? where id = ?", to, isDate(i["next"]) ? i["next"] : to === "lost" ? null : l.next, l.id); await log(c, "lead", `${l.name}: ${to}${str(i, "note") ? ` (${str(i, "note")})` : ""}`); });
  }),
  /** Makes the person a patient. Name, number, source and agreement to offers come along. */
  "lead.convert": door("leads", async (c, i) => {
    const l = await lead(c, i);
    if (l.patient) no("This person is a patient already.");
    const r = await become(c, l, i, null);
    return { say: `${l.name} is a patient now`, id: r.id };
  }),
};
/** Closes an enquiry with the patient it became: the file that is there already, or a new one. A tenant doctor's patients are a practice of their own. */
export async function become(c: Ctx, l: Lead, i: In, tenant: number | null): Promise<{ id: Id; name: string }> {
  const same = await c.db.get<{ id: number; name: string }>("select id, name from patients where replace(mobile, ' ', '') = ? and lower(name) = ? and erased is null and tenant is not distinct from ? order by id", digits(l.mobile), l.name.toLowerCase(), tenant);
  const r = same ?? await addPatient(c, { ...i, name: l.name, mobile: l.mobile, source: l.source }, tenant);
  await c.db.run("update leads set status = 'converted', patient = ?, next = null where id = ?", r.id, l.id);
  if (tenant === null) await c.db.run("update referrals set patient = ? where patient is null and name = ? and mobile = ?", r.id, l.name, l.mobile);
  await log(c, "lead", `${l.name} became a patient`, r.id);
  return r;
}
export async function lead(c: Ctx, i: In): Promise<Lead> { return await c.db.get<Lead & Record<string, never>>("select l.*, null as person from leads l where id = ?", int(i, "id")) ?? no("That enquiry was not found.", 404); }
export { day, plural };
