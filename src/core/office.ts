import { ONE_DUE } from "./flow";
import { can, type Ctx, DEFAULTS, doctors, doctorsFor, door, hush, log, patient, put, rights, ROLE, type Role, type Settings, settings, visitSql } from "./access";
import { addDays, clock, date, daysFrom, digits, dmy, type Id, type In, int, isDate, list, need, no, opt, pick, plural, str, strs, type Val, weekday, yes } from "./kit";
import { cards, services, STATUS } from "./diary";
import { advance, bills, closing, DUE } from "./bills";
import { items } from "./stock";
import { DEMO_PASSWORD, type Export, EXPORTS, FLAG, MODES } from "./words";
import { KIND, years } from "./visits";
import { askCounts, firstAsks, handOver } from "./asks";

// The owner's side: home figures, money out, reports, the team, settings, and one patient's data on request.

/** How passwords are kept. The server puts a real hash here; the try-out page in a browser has none. */
export const crypt = { hash: (p: string): string => `plain:${p}`, same: (p: string, h: string): boolean => h === `plain:${p}` };

function range(c: Ctx, i: In): [string, string] {
  const to = isDate(i["to"]) ? i["to"] : c.now.date, from = isDate(i["from"]) ? i["from"] : `${to.slice(0, 8)}01`;
  return from <= to ? [from, to] : no("The first day is after the last day.");
}
const sum = async (c: Ctx, sql: string, ...p: Val[]): Promise<number> => (await c.db.get<{ n: number }>(sql, ...p))?.n ?? 0;

export async function report(c: Ctx, from: string, to: string) {
  const inv = await bills(c, "cancelled is null and date between ? and ?", from, to), net = new Map(inv.map((b) => [b.id, b.total ? (b.total - b.credit) / b.total : 0]));
  const by = (rows: { key: string; paise: number; invoice: string }[]) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.key, (m.get(r.key) ?? 0) + r.paise * (net.get(r.invoice) ?? 0));
    return [...m].map(([name, paise]) => ({ name, paise: Math.round(paise) })).filter((x) => x.paise > 0).sort((a, b) => b.paise - a.paise);
  };
  const L = "select %, l.invoice, l.qty * l.paise - l.discount as paise from lines l join invoices i on i.id = l.invoice join patients p on p.id = i.patient where i.cancelled is null and i.date between ? and ?";
  const seen = await c.db.all<{ patient: number; first: string }>("select patient, min(date) as first from appts where status = 'done' group by patient"), came = new Set((await c.db.all<{ patient: number }>("select distinct patient from appts where status = 'done' and date between ? and ?", from, to)).map((x) => x.patient));
  const fresh = seen.filter((x) => came.has(x.patient) && x.first >= from).length, done = await sum(c, "select count(*) n from appts where status = 'done' and date between ? and ?", from, to), missed = await sum(c, "select count(*) n from appts where status = 'noshow' and date between ? and ?", from, to);
  const leads = await sum(c, "select count(*) n from leads where substr(made, 1, 10) between ? and ?", from, to), won = await sum(c, "select count(*) n from leads where status = 'converted' and substr(made, 1, 10) between ? and ?", from, to);
  const paidOn = new Map((await c.db.all<{ date: string; n: number }>("select date, sum(paise) n from payments where mode <> 'Advance' and date between ? and ? group by date", from, to)).map((x) => [x.date, x.n])), billedOn = new Map<string, number>();
  for (const b of inv) billedOn.set(b.date, (billedOn.get(b.date) ?? 0) + b.total - b.credit);
  const days = Array.from({ length: Math.min(366, daysFrom(from, to) + 1) }, (_, k) => addDays(from, k)).map((d) => ({ date: d, billed: billedOn.get(d) ?? 0, collected: paidOn.get(d) ?? 0 }));
  const out = await c.db.all<{ kind: string; category: string; n: number }>("select kind, category, sum(paise) n from expenses where cancelled is null and date between ? and ? group by kind, category order by n desc", from, to);
  const packs = await c.db.all<{ total: number; paise: number; used: number }>("select k.total, k.paise, (select count(*) from pack_uses u where u.pack = k.id and u.reversed is null) as used from packs k join invoices i on i.id = k.invoice where i.cancelled is null and k.closed is null and k.expiry >= ?", c.now.date);
  const stock = await c.db.all<{ expiry: string; v: number }>("select b.expiry, b.qty * i.buy as v from batches b join items i on i.id = b.item where b.qty > 0"), good = stock.filter((s) => s.expiry >= c.now.date);
  const collected = days.reduce((t, d) => t + d.collected, 0), total = (k: string) => out.filter((x) => x.kind === k).reduce((t, x) => t + x.n, 0);
  return {
    from, to, days, billed: inv.reduce((t, b) => t + b.total - b.credit, 0), collected, dues: (await bills(c, "due > 0")).reduce((t, b) => t + b.due, 0),
    treatments: by(await c.db.all(L.replace("%", "l.label as key"), from, to)), sources: by(await c.db.all(L.replace("%", "p.source as key"), from, to)),
    fresh, repeat: came.size - fresh, done, missed, leads, won,
    liability: packs.reduce((t, k) => t + Math.round((k.paise * Math.max(0, k.total - k.used)) / k.total), 0),
    stock: good.reduce((t, s) => t + s.v, 0), expired: stock.reduce((t, s) => t + s.v, 0) - good.reduce((t, s) => t + s.v, 0), soon: good.filter((s) => daysFrom(c.now.date, s.expiry) <= 90).reduce((t, s) => t + s.v, 0),
    expenses: out.filter((x) => x.kind === "expense").map((x) => ({ name: x.category, paise: x.n })), spent: total("expense"), payouts: total("payout"), rent: total("rent"), left: collected + total("rent") - total("expense") - total("payout"),
  };
}

/** Cells that start like a formula get a quote, so a spreadsheet does not run them. */
const cell = (v: Val): string => { const s = v === null ? "" : typeof v === "number" ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
async function sheet(c: Ctx, k: Export, from: string, to: string): Promise<{ head: string[]; rows: Val[][] }> {
  const rs = (p: number) => p / 100;
  if (k === "bills") return { head: ["Bill", "Date", "Patient ID", "Patient", "Items", "Total", "Paid", "Due", "Credit", "Status", "Reason"], rows: (await bills(c, "date between ? and ? order by n", from, to)).map((b) => [b.id, dmy(b.date), b.no, b.name, b.what, rs(b.total), rs(b.paid), rs(b.due), rs(b.credit), b.cancelled ? "Cancelled" : b.due > 0 ? "Due" : "Paid", b.reason]) };
  if (k === "payments") return { head: ["Date", "Time", "Bill", "Patient", "Amount", "Mode", "Taken by", "Note"], rows: (await c.db.all<{ date: string; time: number; invoice: string | null; name: string; paise: number; mode: string; who: string; reason: string }>("select y.*, p.name, u.name as who from payments y join patients p on p.id = y.patient join users u on u.id = y.by where y.date between ? and ? order by y.id", from, to)).map((y) => [dmy(y.date), clock(y.time), y.invoice ?? "Advance", y.name, rs(y.paise), y.mode, y.who, y.reason]) };
  if (k === "visits") return { head: ["Date", "Time", "Patient ID", "Patient", "Treatment", "Doctor", "Room", "Status", "Bill"], rows: (await cards(c, "a.date between ? and ?", from, to)).map((a) => [dmy(a.date), clock(a.start), a.no, a.name, a.what, a.short, a.roomName, STATUS[a.status] ?? "", a.invoice]) };
  if (k === "patients") return { head: ["Patient ID", "Name", "Mobile", "Gender", "Source", "Patient since", "Offers allowed"], rows: (await c.db.all<{ no: string; name: string; mobile: string; gender: string; source: string; since: string; ok: number }>("select p.*, exists (select 1 from consents s where s.patient = p.id and s.kind = 'offers' and s.withdrawn is null) as ok from patients p where p.erased is null and p.tenant is null and p.since between ? and ? order by p.id", from, to)).map((p) => [p.no, p.name, p.mobile, p.gender, p.source, dmy(p.since), p.ok ? "Yes" : "No"]) };
  if (k === "stock") return { head: ["Item", "Kind", "Batch", "Expiry", "Quantity", "Purchase price", "Value", "Supplier"], rows: (await c.db.all<{ name: string; kind: string; no: string; expiry: string; qty: number; buy: number; supplier: string }>("select i.name, i.kind, b.no, b.expiry, b.qty, i.buy, b.supplier from batches b join items i on i.id = b.item where b.qty > 0 order by i.name, b.expiry")).map((b) => [b.name, b.kind, b.no, dmy(b.expiry), b.qty, rs(b.buy), rs(b.buy * b.qty), b.supplier]) };
  if (k === "expenses") return { head: ["Date", "Kind", "Category", "Name", "Amount", "Mode", "Note", "Cancelled"], rows: (await c.db.all<{ date: string; kind: string; category: string; payee: string; paise: number; mode: string; note: string; cancelled: string | null }>("select * from expenses where date between ? and ? order by date, id", from, to)).map((e) => [dmy(e.date), e.kind, e.category, e.payee, rs(e.paise), e.mode, e.note, e.cancelled]) };
  return { head: ["Name", "Mobile", "Interest", "Source", "Status", "Next step", "Added", "Offers allowed"], rows: (await c.db.all<{ name: string; mobile: string; interest: string; source: string; status: string; next: string | null; made: string; offers: number }>("select * from leads where substr(made, 1, 10) between ? and ? order by id", from, to)).map((l) => [l.name, l.mobile, l.interest, l.source, l.status, l.next ? dmy(l.next) : "", dmy(l.made), l.offers ? "Yes" : "No"]) };
}

const PUBLIC = ["clinic", "address", "phone", "gstin", "open", "close", "closed", "idle", "lateCall", "lateMove", "staffDiscount", "gstIncluded", "rxDays", "recordYears", "sources", "expenseKinds", "crossFinish", "ownerTenantNotes", "receptionAllergies", "homeoPacks", "referralOffers", "demo"] as const satisfies readonly (keyof Settings)[];
export const officeGets = {
  /** Who is signed in, and the lists every screen needs. */
  me: door(null, async (c) => {
    const s = await settings(c.db), u = await c.db.get<{ motion: string; must_change: number; login: string }>("select motion, must_change, login from users where id = ?", c.me.id);
    return {
      ...c.me, job: ROLE[c.me.role], login: u?.login ?? "", motion: (u?.motion ?? "full") as "full" | "calm" | "still", mustChange: u?.must_change === 1, rights: rights(c.me.role), now: c.now,
      settings: Object.fromEntries(PUBLIC.map((k) => [k, s[k]])) as Pick<Settings, (typeof PUBLIC)[number]>,
      doctors: (await doctorsFor(c)).map(({ reg, qual, ...d }) => ({ ...d, ready: Boolean(reg && qual) })), services: (await services(c.db)).map((s) => (can(c, "owner") ? s : { ...s, uses: [] })),
      rooms: (await c.db.all<{ id: number; name: string; tenant: number; plan: string }>("select * from rooms where active = 1 order by id")).filter((r) => (c.me.role === "tenant" ? r.tenant === 1 : can(c, "money") || r.tenant === 0)),
      machines: c.me.role === "tenant" ? [] : await c.db.all<{ id: number; name: string }>("select id, name from machines where active = 1 order by id"),
    };
  }),
  /** What needs someone today. Each person gets only what is theirs to do. */
  home: door(null, async (c) => {
    const money = can(c, "money"), stock = can(c, "stock"), d = c.now.date;
    const flags = stock ? (await items(c, "active = 1")).filter((i) => i.flags.length && (c.me.role !== "reception" || i.kind !== "Consumable")) : [];
    return {
      calls: can(c, "follow") ? await sum(c, `select count(*) n from follows f join patients p on p.id = f.patient where f.done is null and f.date <= ? and p.active = 1 and ${ONE_DUE} and ${c.me.role === "tenant" ? `p.tenant = ${c.me.id}` : c.me.role === "doctor" ? "p.tenant is null" : "true"} and ${money ? "true" : "f.kind not in ('due','pack','member')"}`, d) : 0,
      collected: money ? (await closing(c, d)).collected : 0, dues: money ? await sum(c, `select coalesce(sum(x), 0) n from (select ${DUE} as x from invoices i) where x > 0`) : 0,
      stock: flags.slice(0, 6).map((i) => ({ id: i.id, name: i.name, say: FLAG[i.flags[0] ?? "low"] })), alerts: flags.length,
      leads: can(c, "leads") ? await sum(c, "select count(*) n from leads where next <= ? and status not in ('converted','lost')", d) : 0,
      ending: money ? await sum(c, "select count(*) n from packs k join invoices i on i.id = k.invoice where i.cancelled is null and k.closed is null and k.expiry between ? and ? and k.total > (select count(*) from pack_uses u where u.pack = k.id and u.reversed is null)", d, addDays(d, 30)) : 0,
      unconfirmed: can(c, "book") ? await sum(c, `select count(*) n from appts a where a.date = ? and a.status = 'booked' and ${visitSql(c)}`, await nextOpen(c)) : 0, next: await nextOpen(c),
      setup: can(c, "owner") ? await gaps(c) : [],
      ready: can(c, "clinical") ? await sum(c, "select count(*) n from appts a join services s on s.id = a.service where a.doctor = ? and a.date = ? and a.status = 'inroom' and s.treatment = 1 and exists (select 1 from treatments t where t.appt = a.id)", c.me.id, d) : 0,
      // Booked people in a time when the doctor is away now. The first such doctor, so one tap leads to the list.
      blocked: can(c, "desk") ? await c.db.get<{ doctor: number; n: number }>("select a.doctor, count(*) n from appts a where a.date >= ? and a.status in ('booked','confirmed','arrived') and exists (select 1 from blocks b where b.doctor = a.doctor and b.date = a.date and a.start < b.start + b.mins and a.start + a.mins > b.start) group by a.doctor order by a.doctor", d) ?? null : null,
      ...await askCounts(c), waiting: await firstAsks(c), request: can(c, "desk") ? await newest(c) : null, requests: can(c, "desk") ? await sum(c, "select count(*) n from leads where status = 'new' and by is null") : 0,
    };
  }),
  report: door("owner", async (c, i) => await report(c, ...range(c, i))),
  expenses: door("owner", async (c, i) => { const [a, b] = range(c, i); return await c.db.all<{ id: number; kind: string; category: string; payee: string; paise: number; mode: string; date: string; note: string; cancelled: string | null; who: string }>("select e.*, u.name as who from expenses e join users u on u.id = e.by where e.date between ? and ? order by e.date desc, e.id desc", a, b); }),
  referrals: door("leads", async (c) => await c.db.all<{ id: number; doctor: number; short: string; name: string; mobile: string; note: string; date: string; patient: number | null; flyer: string | null; offer: string; sample: string; visits: number; paise: number }>(`select r.*, d.short, (select count(*) from appts a where a.patient = r.patient and a.date >= r.date and a.status not in ('cancelled','noshow')) as visits,
    coalesce((select sum(y.paise) from payments y where y.patient = r.patient and y.date >= r.date and y.mode <> 'Advance'), 0) as paise from referrals r join doctors d on d.id = r.doctor order by r.id desc`)),
  audit: door("owner", async (c, i) => {
    // A tenant doctor's patients: the owner reads who did what, but not the words, also not by searching for them.
    const all = (await settings(c.db)).ownerTenantNotes, q = str(i, "q", 80), before = opt(i, "before") ?? Number.MAX_SAFE_INTEGER;
    return (await c.db.all<{ id: number; at: string; who: string; act: string; what: string; tenant: number | null }>("select a.id, a.at, coalesce(u.name, 'Outside the clinic') as who, a.act, a.what, p.tenant from audit a left join users u on u.id = a.who left join patients p on p.id = a.patient where a.id < ? and (? = '' or lower(a.what) like ? or lower(u.name) like ?) order by a.id desc limit 60", before, q, `%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`))
      .map(({ tenant, ...l }) => ({ ...l, what: tenant === null || all ? l.what : hush(l.act, l.what) })).filter((l) => `${l.what}\n${l.who}`.toLowerCase().includes(q.toLowerCase()));
  }),
  team: door("owner", async (c) => {
    const d = new Map((await doctors(c.db)).map((x) => [x.id, x]));
    return (await c.db.all<{ id: number; name: string; login: string; role: Role; active: number }>("select id, name, login, role, active from users order by active desc, id")).map((u) => ({ ...u, active: u.active === 1, job: ROLE[u.role], doctor: d.get(u.id) ?? null }));
  }),
  setup: door("owner", async (c) => ({
    gaps: await gaps(c),
    texts: await Promise.all((await c.db.all<{ id: number; kind: string; service: number | null; version: number; body: string }>("select * from consent_texts where active = 1 order by kind desc, service")).map(async (t) => ({ ...t, title: t.service ? (await services(c.db)).find((s) => s.id === t.service)?.name ?? "" : t.kind === "treatment" ? "Every other treatment" : KIND[t.kind] ?? "" }))),
    plans: await c.db.all<{ id: number; name: string; service: number; sessions: number; paise: number; days: number; gst: number | null; active: number }>("select * from plans order by active desc, name"),
    members: (await c.db.all<{ id: number; name: string; paise: number; discount: number; includes: string; gst: number | null; active: number }>("select * from member_plans order by active desc, paise")).map((m) => ({ ...m, includes: list<{ service: number; qty: number }>(m.includes) })),
    messages: await c.db.all<{ id: number; name: string; body: string; promo: number }>("select * from messages order by name"),
    backups: await c.db.all<{ id: number; at: string; file: string; bytes: number; how: string; tested: string | null }>("select * from backups order by id desc limit 20"), backupPass: (await settings(c.db)).backupPass !== "",
  })),
};
/** The latest person who asked for a visit on the website. */
async function newest(c: Ctx): Promise<{ id: Id; name: string; what: string; wish: string } | null> {
  const l = await c.db.get<{ id: number; name: string; what: string; day: string | null; part: string }>("select l.id, l.name, coalesce(s.name, l.interest) as what, l.day, l.part from leads l left join services s on s.id = l.service where l.status = 'new' and l.by is null order by l.made desc, l.id desc");
  return l ? { id: l.id, name: l.name, what: l.what, wish: [l.day ? `${weekday(l.day).slice(0, 3)} ${dmy(l.day)}` : "Any day", l.part.toLowerCase()].filter(Boolean).join(", ") } : null;
}
async function nextOpen(c: Ctx): Promise<string> { let d = addDays(c.now.date, 1); for (let k = 0; k < 7 && (await settings(c.db)).closed.includes(weekday(d)); k++) d = addDays(d, 1); return d; }
/** What the owner still has to fill in before real use. */
export async function gaps(c: Ctx): Promise<string[]> {
  const s = await settings(c.db), out: string[] = [], d = (await doctors(c.db)).filter((x) => !x.reg || !x.qual), g = await sum(c, "select (select count(*) from services where gst is null and active = 1) + (select count(*) from items where gst is null and active = 1 and kind <> 'Consumable') + (select count(*) from plans where gst is null and active = 1) n");
  if (d.length) out.push(`Degree or registration number is missing for ${d.map((x) => x.short).join(" and ")}`);
  const free = await sum(c, "select count(*) n from services where paise = 0 and active = 1");
  if (free) out.push(`${plural(free, "treatment")} ${free === 1 ? "has" : "have"} no price yet`);
  if (g) out.push(`${plural(g, "price")} ${g === 1 ? "has" : "have"} no GST rate yet. Ask your CA`);
  if (!s.address) out.push("The clinic address is missing on prescriptions and bills");
  if (!s.demo && !s.backupPass) out.push("Nightly backup is off. Set a backup password");
  return out;
}

export const officeActs = {
  "me.motion": door(null, async (c, i) => { await c.db.run("update users set motion = ? where id = ?", pick(i, "motion", ["full", "calm", "still"], "Choose one."), c.me.id); return { say: "Saved" }; }),
  "me.password": door(null, async (c, i) => {
    const u = await c.db.get<{ pass: string }>("select pass from users where id = ?", c.me.id) ?? no("Sign in again.", 401);
    if ((await settings(c.db)).demo) no("Demo logins keep their password.");
    if (!crypt.same(str(i, "old", 200), u.pass)) no("The old password is not right.");
    if (i["fresh"] === i["old"]) no("Choose a password that is different from the old one.");
    await c.db.run("update users set pass = ?, must_change = 0 where id = ?", crypt.hash(password(i, "fresh")), c.me.id);
    await log(c, "password", "Changed the own password");
    return { say: "Your password is changed" };
  }),
  "expense.add": door("owner", async (c, i) => {
    const kind = pick(i, "kind", ["expense", "payout", "rent"], "Choose what this is."), paise = int(i, "paise", "Enter an amount above ₹0."), on = date(i, "date");
    if (paise <= 0) no("Enter an amount above ₹0.");
    if (on > c.now.date) no("Choose today or an earlier day.");
    const category = kind === "expense" ? pick(i, "category", (await settings(c.db)).expenseKinds, "Choose a category.") : kind === "payout" ? "Payout" : "Room rent", payee = kind === "expense" ? str(i, "payee", 120) : need(i, "payee", kind === "rent" ? "Choose the tenant doctor." : "Write who was paid.", 2);
    await c.db.run("insert into expenses (kind, category, payee, paise, mode, date, note, by) values (?,?,?,?,?,?,?,?)", kind, category, payee, paise, pick(i, "mode", MODES, "Choose how it was paid."), on, str(i, "note"), c.me.id);
    await log(c, "expense", `Added ${category.toLowerCase()} of ₹${paise / 100}${payee ? `, ${payee}` : ""}`);
    return { say: `${category} is saved` };
  }),
  "expense.cancel": door("owner", async (c, i) => {
    const e = await c.db.get<{ category: string; cancelled: string | null }>("select * from expenses where id = ?", int(i, "id")) ?? no("That entry was not found.", 404), why = need(i, "why", "Give a reason first.", 3);
    if (e.cancelled) no("This entry is cancelled already.");
    await c.db.run("update expenses set cancelled = ? where id = ?", why, int(i, "id"));
    await log(c, "expense", `Cancelled ${e.category.toLowerCase()}: ${why}`);
    return { say: "The entry is cancelled" };
  }),
  "referral.add": door("leads", async (c, i) => {
    const d = (await doctors(c.db)).find((x) => x.tenant && x.id === int(i, "doctor", "Choose the tenant doctor.")) ?? no("Choose the tenant doctor."), name = need(i, "name", "Type the name.", 2), mobile = str(i, "mobile", 20), on = (await settings(c.db)).referralOffers;
    if (digits(mobile).length !== 10) no("A mobile number has 10 digits.");
    const flyer = on && isDate(i["flyer"]) ? i["flyer"] : null, offer = on ? str(i, "offer", 120) : "", sample = on ? str(i, "sample", 120) : "", p = opt(i, "patient");
    if (!on && (str(i, "offer") || str(i, "sample"))) no("Referral offers are switched off in Settings.");
    if (offer && (!flyer || daysFrom(flyer, c.now.date) > 30 || flyer > c.now.date)) no("A flyer is good for 30 days from its date.");
    if (offer && await c.db.get("select 1 from referrals where replace(mobile, ' ', '') = ? and offer <> ''", digits(mobile))) no("This person has used an offer already. One for each person.");
    await c.db.run("insert into referrals (doctor, name, mobile, note, date, patient, flyer, offer, sample, by) values (?,?,?,?,?,?,?,?,?,?)", d.id, name, mobile, str(i, "note"), c.now.date, p ? (await patient(c, p)).id : null, flyer, offer, sample, c.me.id);
    await log(c, "referral", `${d.short} referred ${name}`);
    return { say: `${name} is noted for ${d.short}` };
  }),
  "referral.link": door("leads", async (c, i) => {
    const p = await patient(c, int(i, "patient", "Choose a patient."));
    if (!await c.db.get("select 1 from referrals where id = ?", int(i, "id"))) no("That referral was not found.", 404);
    await c.db.run("update referrals set patient = ? where id = ?", p.id, int(i, "id"));
    await log(c, "referral", `Linked a referral to ${p.name}`, p.id);
    return { say: `Linked to ${p.name}` };
  }),
  /** A table for a spreadsheet. The record shows who took it. */
  export: door("owner", async (c, i) => {
    const k = pick(i, "what", Object.keys(EXPORTS) as Export[], "Choose what to export."), [from, to] = range(c, i), s = await sheet(c, k, from, to);
    await log(c, "export", `Exported ${EXPORTS[k].toLowerCase()}, ${dmy(from)} to ${dmy(to)}, ${plural(s.rows.length, "row")}`);
    return { say: `${EXPORTS[k]} exported`, name: `${k}-${from}-to-${to}.csv`, csv: `\uFEFF${[s.head, ...s.rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n` };
  }),

  // ---------- the team ----------
  /** The first login of an empty clinic. The server asks for the setup code before it calls this. */
  "user.first": door("owner", async (c, i) => {
    if (await c.db.get("select 1 from users")) no("This clinic is set up already.", 403);
    const name = need(i, "name", "Type your name.", 3), login = need(i, "login", "Type a login name.", 2).toLowerCase(), clinic = str(i, "clinic", 120);
    if (!/^[a-z0-9._-]+$/.test(login)) no("A login name has only letters, numbers, dots and dashes.");
    await c.db.run("insert into users (id, name, login, pass, role) values (1,?,?,?,'owner')", name, login, crypt.hash(password(i, "password")));
    await c.db.run("insert into doctors (id, short, system, does) values (1, ?, 'homeopathy', '[]')", name);
    if (clinic) await put(c.db, "clinic", clinic);
    await log(c, "setup", "Set up the clinic");
    return { say: "The clinic is ready" };
  }),
  "user.save": door("owner", async (c, i) => {
    const id = opt(i, "id"), name = need(i, "name", "Type the name.", 3), login = need(i, "login", "Type a login name.", 2).toLowerCase(), role = pick(i, "role", Object.keys(ROLE) as Role[], "Choose a role."), active = i["active"] !== false, fresh = str(i, "password", 200);
    if (!/^[a-z0-9._-]+$/.test(login)) no("A login name has only letters, numbers, dots and dashes.");
    if (await c.db.get("select 1 from users where login = ? and id is distinct from ?", login, id)) no("Someone has this login name already.");
    const old = id ? await c.db.get<{ role: Role; active: number }>("select role, active from users where id = ?", id) ?? no("That person was not found.", 404) : null;
    if (id === c.me.id && (!active || role !== "owner")) no("You cannot take away your own owner login.");
    const isDoc = role !== "reception" && role !== "staff";
    if (id && !active && await c.db.get("select 1 from appts where doctor = ? and date >= ? and status in ('booked','confirmed','arrived','inroom')", id, c.now.date)) no("This doctor still has booked visits. Move them first.");
    if (old && (old.role === "tenant") !== (role === "tenant") && await c.db.get("select 1 from appts where doctor = ? union select 1 from patients where tenant = ?", id, id)) no("This person has visits as it is. Make a new login for the new role.");
    if (id && (await settings(c.db)).demo && fresh) no("Demo logins keep their password.");
    // Everyone in the demo has the same password, a new person too.
    const trial = (await settings(c.db)).demo, pass = trial ? (id === null ? crypt.hash(DEMO_PASSWORD) : null) : id === null || fresh ? crypt.hash(password(i, "password")) : null;
    const uid = id ?? await c.db.run("insert into users (name, login, pass, role, must_change) values (?,?,?,?,?)", name, login, pass ?? "", role, trial ? 0 : 1);
    if (id) await c.db.run("update users set name = ?, login = ?, role = ?, active = ? where id = ?", name, login, role, active ? 1 : 0, id);
    if (id && pass) await c.db.run("update users set pass = ?, must_change = 1 where id = ?", pass, id);
    if (id && (pass || !active || old?.role !== role)) await c.db.run("delete from sessions where user = ?", id);
    if (old?.active === 1 && (!active || old.role !== role)) await handOver(c.db, uid, old.role);
    if (isDoc) {
      const start = opt(i, "start") ?? 600, stop = opt(i, "stop") ?? 1140, known = (await services(c.db)).map((s) => s.id);
      if (stop <= start) no("The day ends before it starts.");
      const f = [need(i, "short", "Write the short name, for example Dr. Asha.", 2), str(i, "qual", 120), str(i, "reg", 60), pick(i, "system", ["homeopathy", "modern"], "Choose homeopathy or modern medicine."), JSON.stringify(Array.isArray(i["does"]) ? i["does"].filter((x) => known.includes(x as number)) : []), JSON.stringify(strs(i, "off")), start, stop, pick(i, "tone", ["coral", "aqua", "pink", "sand", "violet", "leaf"], "Choose a colour.")] as const;
      await c.db.run("insert into doctors (short, qual, reg, system, does, off, start, stop, tone, id) values (?,?,?,?,?,?,?,?,?,?) on conflict (id) do update set short=excluded.short, qual=excluded.qual, reg=excluded.reg, system=excluded.system, does=excluded.does, off=excluded.off, start=excluded.start, stop=excluded.stop, tone=excluded.tone", ...f, uid);
    }
    await log(c, "team", `${id ? "Changed" : "Added"} the login of ${name}, ${ROLE[role].toLowerCase()}${!active ? ", switched off" : ""}${id && pass ? ", new password" : ""}`);
    return { say: id === null && trial ? `${name} is saved and can sign in with the demo password` : `${name} is saved` };
  }),

  // ---------- settings ----------
  "settings.save": door("owner", async (c, i) => {
    const done: string[] = [];
    for (const k of PUBLIC) {
      if (k === "demo" || !(k in i)) continue;
      const v = i[k], d = DEFAULTS[k];
      if (typeof d === "number" ? typeof v !== "number" || !Number.isSafeInteger(v) || v < 0 : Array.isArray(d) ? !Array.isArray(v) : typeof v !== typeof d) no("One of the values is not right. Check them again.");
      if (JSON.stringify((await settings(c.db))[k]) === JSON.stringify(v)) continue;
      await put(c.db, k, Array.isArray(d) ? strs(i, k) : typeof v === "string" ? v.trim().slice(0, 300) : v);
      done.push(k);
    }
    const s = await settings(c.db);
    if (!s.clinic) no("Write the clinic's name.");
    if (s.close <= s.open || s.close > 1440) no("The clinic closes before it opens.");
    if (s.idle < 1 || s.idle > 240) no("Sign out after 1 to 240 minutes.");
    if (s.lateCall < 5 || s.lateMove > 120 || s.lateMove < s.lateCall) no("Call after 5 to 120 minutes, and offer a new time at the same moment or later.");
    if (s.staffDiscount > 100) no("The discount limit is at most 100%.");
    if (s.recordYears < 3) no("Keep records for at least 3 years.");
    if (!s.sources.length || !s.expenseKinds.length) no("Keep at least one entry in each list.");
    if (done.length) await log(c, "settings", `Changed settings: ${done.join(", ")}`);
    return { say: done.length ? "Settings are saved" : "Nothing changed" };
  }),
  "service.save": door("owner", async (c, i) => {
    const id = opt(i, "id"), mins = int(i, "mins", "Write how many minutes."), paise = int(i, "paise", "Write the price."), gst = rate(i), old = id ? (await services(c.db)).find((s) => s.id === id) : undefined;
    if (mins < 5 || mins > 480 || paise < 0) no("Check the minutes and the price.");
    const rooms = (await c.db.all<{ id: number }>("select id from rooms")).map((r) => r.id), f = [need(i, "name", "Write the name.", 2), mins, paise, JSON.stringify(Array.isArray(i["rooms"]) ? i["rooms"].filter((x) => rooms.includes(x as number)) : []), opt(i, "machine"), yes(i, "treatment") ? 1 : 0, yes(i, "homeo") ? 1 : 0, await uses(c, i), gst] as const;
    if (id) await c.db.run("update services set name=?, mins=?, paise=?, rooms=?, machine=?, treatment=?, homeo=?, uses=?, gst=?, active=? where id=?", ...f, i["active"] === false ? 0 : 1, id);
    else await c.db.run("insert into services (name, mins, paise, rooms, machine, treatment, homeo, uses, gst) values (?,?,?,?,?,?,?,?,?)", ...f);
    await log(c, "price", old && old.paise !== paise ? `Changed the price of ${f[0]} from ₹${old.paise / 100} to ₹${paise / 100}` : `Saved the treatment ${f[0]}`);
    return { say: `${f[0]} is saved` };
  }),
  "plan.save": door("owner", async (c, i) => {
    const id = opt(i, "id"), sv = (await services(c.db)).find((s) => s.id === int(i, "service", "Choose the treatment.")) ?? no("Choose the treatment."), n = int(i, "sessions", "Write how many sessions."), paise = int(i, "paise", "Write the price."), days = int(i, "days", "Write how many days it is good for.");
    if (sv.homeo && !(await settings(c.db)).homeoPacks) no("Prepaid packages for homeopathy are off. The homeopathy commission named them in January 2026.");
    if (n < 2 || n > 60 || paise <= 0 || days < 7) no("Check the sessions, the price and the days.");
    const f = [need(i, "name", "Write the name.", 3), sv.id, n, paise, days, rate(i)] as const;
    if (id) await c.db.run("update plans set name=?, service=?, sessions=?, paise=?, days=?, gst=?, active=? where id=?", ...f, i["active"] === false ? 0 : 1, id);
    else await c.db.run("insert into plans (name, service, sessions, paise, days, gst) values (?,?,?,?,?,?)", ...f);
    await log(c, "price", `Saved the package ${f[0]}, ₹${paise / 100}`);
    return { say: `${f[0]} is saved` };
  }),
  "memberplan.save": door("owner", async (c, i) => {
    const id = opt(i, "id"), paise = int(i, "paise", "Write the monthly fee."), off = opt(i, "discount") ?? 0, inc = (Array.isArray(i["includes"]) ? (i["includes"] as In[]) : []).map((x) => ({ service: int(x, "service", "Choose the treatment."), qty: int(x, "qty", "Write how many.") })).filter((x) => x.qty > 0);
    if (paise <= 0 || off < 0 || off > 100) no("Check the fee and the discount.");
    const f = [need(i, "name", "Write the name.", 2), paise, off, JSON.stringify(inc), rate(i)] as const;
    if (id) await c.db.run("update member_plans set name=?, paise=?, discount=?, includes=?, gst=?, active=? where id=?", ...f, i["active"] === false ? 0 : 1, id);
    else await c.db.run("insert into member_plans (name, paise, discount, includes, gst) values (?,?,?,?,?)", ...f);
    await log(c, "price", `Saved the membership ${f[0]}, ₹${paise / 100}`);
    return { say: `${f[0]} is saved` };
  }),
  /** A changed text gets the next version. Signed consents keep the text they were signed with. */
  "text.save": door("owner", async (c, i) => {
    const kind = pick(i, "kind", ["treatment", "photo", "marketing", "offers"], "Choose what the text is for."), sv = kind === "treatment" ? opt(i, "service") : null, body = typeof i["body"] === "string" ? i["body"].trim().slice(0, 8000) : "";
    if (body.length < 40) no("Write the whole text.");
    const old = await c.db.get<{ version: number; body: string }>("select version, body from consent_texts where kind = ? and service is not distinct from ? and active = 1", kind, sv);
    if (old?.body === body) return { say: "Nothing changed" };
    await c.db.run("update consent_texts set active = 0 where kind = ? and service is not distinct from ?", kind, sv);
    await c.db.run("insert into consent_texts (kind, service, version, body) values (?,?,?,?)", kind, sv, (old?.version ?? 0) + 1, body);
    await log(c, "settings", `New consent text, version ${(old?.version ?? 0) + 1}: ${sv ? (await services(c.db)).find((s) => s.id === sv)?.name : KIND[kind]}`);
    return { say: `Version ${(old?.version ?? 0) + 1} is in use now` };
  }),
  "message.save": door("leads", async (c, i) => {
    const id = opt(i, "id"), f = [need(i, "name", "Name the message.", 2), need(i, "body", "Write the message.", 5), yes(i, "promo") ? 1 : 0] as const;
    if (id) await c.db.run("update messages set name = ?, body = ?, promo = ? where id = ?", ...f, id); else await c.db.run("insert into messages (name, body, promo) values (?,?,?)", ...f);
    await log(c, "settings", `Saved the message ${f[0]}`);
    return { say: `${f[0]} is saved` };
  }),

  // ---------- one patient's data ----------
  "patient.file": door("owner", async (c, i) => {
    const p = await patient(c, int(i, "id"));
    await log(c, "export", `Exported the file of ${p.name}`, p.id);
    return { say: "The file is ready", name: `${p.no}.html`, html: await file(c, p.id) };
  }),
  /** Removes who the person is, once the law no longer needs the record. Bills stay, without the name. */
  "patient.erase": door("owner", async (c, i) => {
    const p = await patient(c, int(i, "id")), why = need(i, "why", "Give a reason first.", 3), s = await settings(c.db), last = (await c.db.get<{ d: string | null }>("select max(d) d from (select max(date) d from appts where patient = ? union select max(date) from payments where patient = ? union select max(date) from invoices where patient = ?)", p.id, p.id, p.id))?.d;
    if (last && daysFrom(last, c.now.date) < s.recordYears * 365) no(`The clinic must keep this record until ${dmy(addDays(last, s.recordYears * 365))}. You can close the file now.`);
    // Whom the tenant doctor sent over stands on two more lists, without a link to this file. A file of the clinic's own stays the clinic's.
    if (p.tenant !== null) {
      await c.db.run("update leads set status = 'lost', next = null, name = 'Removed', mobile = '', interest = '', note = '', service = null, day = null, part = '' where source = 'Tenant doctor' and patient is null and name = ? and mobile = ?", p.name, p.mobile);
      await c.db.run("update referrals set name = 'Removed', mobile = '', note = '' where doctor = ? and patient is null and name = ? and mobile = ?", p.tenant, p.name, p.mobile);
    } else await c.db.run("update leads set status = case when status = 'converted' then status else 'lost' end, next = null, name = 'Removed', mobile = '', interest = '', note = '', service = null, day = null, part = '' where patient is null and source <> 'Tenant doctor' and lower(name) = ? and replace(mobile, ' ', '') = ?", p.name.toLowerCase(), digits(p.mobile));
    // The stock list says what a thing was used for, and the last steps can hold whole rows.
    await c.db.run("update moves set why = case when kind = 'sale' then 'Sold' else 'Used in a visit' end where kind in ('sale','use') and (ref in (select id from invoices where patient = ?) or ref in (select 'visit-' || cast(id as text) from appts where patient = ?))", p.id, p.id);
    await c.db.run("delete from undos where (tbl = 'appts' and row in (select id from appts where patient = ?)) or (tbl = 'follows' and row in (select id from follows where patient = ?)) or (tbl = 'leads' and row in (select id from leads where patient = ? or name = 'Removed'))", p.id, p.id, p.id);
    await c.db.run("update patients set name = 'Removed', mobile = '', alt = '', dob = null, age = null, age_on = null, address = '', job = '', employer = '', allergies = '[]', history = '', concern = '', referrer = '', guardian = '', active = 0, erased = ? where id = ?", c.now.at, p.id);
    await c.db.run("update photos set data = '', removed = coalesce(removed, ?) where patient = ?", c.now.at, p.id);
    await c.db.run("update consents set signer = 'Removed', signature = '' where patient = ?", p.id);
    await c.db.run("update treatments set note = '', adverse = '' where patient = ?", p.id);
    await c.db.run("update appts set note = '', why = '', coming = '', wants = '' where patient = ?", p.id);
    await c.db.run("update rx set replaced = null where patient = ?", p.id);
    await c.db.run("delete from rx where patient = ?", p.id);
    await c.db.run("delete from follows where patient = ?", p.id);
    await c.db.run("delete from nexts where patient = ?", p.id);
    await c.db.run("update asks set say = '', answer = '', status = 'closed', closed = coalesce(closed, ?) where patient = ?", c.now.at, p.id);
    await c.db.run("update links set closed = ? where patient = ? and closed is null", c.now.at, p.id);
    await c.db.run("update leads set name = 'Removed', mobile = '', interest = '', note = '', service = null, day = null, part = '' where patient = ?", p.id);
    await c.db.run("update referrals set name = 'Removed', mobile = '', note = '' where patient = ?", p.id);
    await log(c, "erase", `Removed the personal data of ${p.no}: ${why}`, p.id);
    return { say: `The personal data of ${p.no} is removed` };
  }),
};
function password(i: In, k: string): string { const v = i[k]; return typeof v === "string" && v.length >= 10 && v.length <= 200 ? v : no("A password needs at least 10 characters."); }
function rate(i: In): number | null { const g = opt(i, "gst"); return g !== null && (g < 0 || g > 4000) ? no("Write a GST rate between 0 and 40.") : g; }
async function uses(c: Ctx, i: In): Promise<string> {
  const it = (await c.db.all<{ id: Id }>("select id from items where kind = 'Consumable'")).map((x) => x.id);
  return JSON.stringify((Array.isArray(i["uses"]) ? (i["uses"] as In[]) : []).filter((u) => it.includes(u["item"] as number) && Number.isSafeInteger(u["qty"]) && (u["qty"] as number) > 0).map((u) => ({ item: u["item"], qty: u["qty"] })));
}
const ASKED: Record<string, string> = { help: "Question between colleagues", sale: "Question about a product", refund: "Money back", reaction: "Skin reaction", question: "Your question", problem: "Problem you told us about", refused: "Treatment you did not agree to" };
const h = (s: unknown): string => String(s ?? "").replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x] ?? x);
/** Everything the clinic holds about one person, as a page they can read. The tenant doctor's notes are not the clinic's to give. */
async function file(c: Ctx, id: Id): Promise<string> {
  const p = await c.db.get("select * from patients where id = ?", id) ?? no("That patient was not found.", 404), s = await settings(c.db), own = p["tenant"] === null || s.ownerTenantNotes;
  const table = (title: string, head: string[], rows: unknown[][]) => rows.length ? `<h2>${h(title)}</h2><table><tr>${head.map((x) => `<th>${h(x)}`).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => `<td>${h(x)}`).join("")}</tr>`).join("")}</table>` : "";
  const facts: [string, unknown][] = [["Patient ID", p["no"]], ["Name", p["name"]], ["Mobile", p["mobile"]], ["Other mobile", p["alt"]], ["Date of birth", p["dob"] ? dmy(String(p["dob"])) : ""], ["Age", years(p, c.now.date)], ["Gender", p["gender"]], ["Address", p["address"]], ["Occupation", p["job"]], ["Employer", p["employer"]], ["Heard of us from", p["source"]], ["Referred by", p["referrer"]], ["Guardian", p["guardian"]], ["Allergies", own ? list<string>(p["allergies"]).join(", ") : ""], ["Medical history", own ? p["history"] : ""], ["Main concern", own ? p["concern"] : ""], ["Patient since", dmy(String(p["since"]))], ["Paid in advance", await advance(c, id) / 100 || ""]];
  const visits = await Promise.all((await cards(c, "a.patient = ?", id)).map(async (a) => { const t = own ? await c.db.get("select * from treatments where appt = ?", a.id) : undefined, x = await c.db.get<{ note: string; why: string; wants: string }>("select note, why, wants from appts where id = ?", a.id), n = [own ? x?.why : "", x?.wants, own ? x?.note : ""].filter(Boolean).join("; "); return [dmy(a.date), clock(a.start), a.what, a.short, STATUS[a.status], [t?.["area"], t?.["energy"], t?.["pulse"], t?.["passes"], t?.["shots"], t?.["skin"], t?.["adverse"], t?.["note"], n].filter(Boolean).join("; ")]; }));
  const rx = own ? (await c.db.all<{ at: string; version: number; diagnosis: string; advice: string; lines: string }>("select * from rx where patient = ? order by id", id)).map((x) => [dmy(x.at), x.version, x.diagnosis, list<{ name: string; dose: string }>(x.lines).map((l) => `${l.name}: ${l.dose}`).join("; "), x.advice]) : [];
  const calls = (await c.db.all<{ date: string; why: string; kind: string; done: string | null; result: string; note: string }>("select date, why, kind, done, result, note from follows where patient = ? order by date, id", id)).map((x) => [dmy(x.date), own || x.kind !== "own" ? x.why : "", x.done ? dmy(x.done) : "", x.result, own ? x.note : ""]);
  const plans = own ? (await c.db.all<{ made: string; name: string; sessions: number; date: string | null; status: string }>("select n.made, s.name, n.sessions, n.date, n.status from nexts n join services s on s.id = n.service where n.patient = ? order by n.id", id)).map((x) => [dmy(x.made), x.name, x.sessions, x.date ? dmy(x.date) : "", x.status]) : [];
  const asks = own ? (await c.db.all<{ made: string; kind: string; say: string; answer: string }>("select made, kind, say, answer from asks where patient = ? order by id", id)).map((x) => [dmy(x.made), ASKED[x.kind], x.say, x.answer]) : [];
  const photos = own ? await c.db.all<{ date: string; area: string; angle: string; stage: string; data: string }>("select * from photos where patient = ? and removed is null order by date", id) : [];
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${h(p["no"])}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:900px;margin:24px auto;padding:0 16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:6px 10px;text-align:left;vertical-align:top}img{max-width:280px}</style><h1>${h(s.clinic)}: your data</h1><p>Made on ${dmy(c.now.date)}. This is everything the clinic keeps about you${own ? "" : ", except the notes of your own doctor. Ask that doctor for them"}.</p>${table("You", ["What", "Value"], facts.filter((f) => f[1]))}${table("Visits", ["Date", "Time", "Treatment", "Doctor", "Status", "Record"], visits)}${table("Prescriptions", ["Date", "Version", "Diagnosis", "Medicines", "Advice"], rx)}${table("What the doctor planned next", ["Date", "Treatment", "Sessions", "From", "Status"], plans)}${table("Calls", ["Day", "About", "Called on", "Result", "Note"], calls)}${table("Questions in the team about you", ["Date", "About", "Question", "Answer"], asks)}${table("Bills", ["Bill", "Date", "For", "Total ₹", "Paid ₹", "Due ₹"], (await bills(c, "patient = ? order by n", id)).map((b) => [b.id, dmy(b.date), b.what, b.total / 100, b.paid / 100, b.cancelled ? "Cancelled" : b.due / 100]))}${table("Consents", ["Date", "For", "Signed by", "Withdrawn"], (await c.db.all<{ at: string; kind: string; what: string | null; signer: string; withdrawn: string | null }>(`select s.at, s.kind, v.name as what, s.signer, s.withdrawn from consents s left join services v on v.id = s.service where s.patient = ? ${own ? "" : "and s.kind = 'offers'"} order by s.id`, id)).map((x) => [dmy(x.at), x.what ? `${KIND[x.kind]}: ${x.what}` : KIND[x.kind], x.signer, x.withdrawn ? dmy(x.withdrawn) : ""]))}${table("Who opened or changed your file", ["When", "Who", "What"], (await c.db.all<{ at: string; who: string; act: string; what: string }>("select a.at, coalesce(u.name, 'Outside the clinic') as who, a.act, a.what from audit a left join users u on u.id = a.who where a.patient = ? order by a.id", id)).map((a) => [`${dmy(a.at)} ${a.at.slice(11)}`, a.who, own ? a.what : hush(a.act, a.what)]))}${photos.map((f) => `<figure><img src="${h(f.data)}" alt=""><figcaption>${h(`${f.stage}, ${dmy(f.date)}, ${f.area}, ${f.angle}`)}</figcaption></figure>`).join("")}</html>`;
}
