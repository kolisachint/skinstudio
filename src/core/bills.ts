import { can, type Ctx, door, log, patient, reads, settings } from "./access";
import { addDays, addMonth, date, type Db, daysFrom, dmy, type Id, type In, inr, int, isDate, list, need, no, opt, pick, plural, str, yes } from "./kit";
import { MODES } from "./words";
import { services } from "./diary";
import { raise, returned } from "./asks";
import { call, uncall } from "./flow";
import { giveBack, items, saleWarning, take } from "./stock";
import { attach, member, packs, usedOf } from "./visits";

// Bills, payments, packages and memberships. Numbers are never reused and nothing is deleted.

export interface NewLine { kind: "service" | "product" | "pack" | "member"; ref: Id | null; label: string; qty: number; paise: number; discount: number; gst: number | null }
export interface Bill {
  id: string; patient: number; name: string; no: string; date: string; credit: number; cancelled: string | null; reason: string; total: number; paid: number; due: number; age: number; what: string;
}
const TOTAL = "(select coalesce(sum(l.qty * l.paise - l.discount), 0) from lines l where l.invoice = i.id)";
const PAID = "(select coalesce(sum(y.paise), 0) from payments y where y.invoice = i.id)";
export const DUE = `case when i.cancelled is null then ${TOTAL} - i.credit - ${PAID} else 0 end`;
export async function bills(c: Ctx, where: string, ...p: (string | number)[]): Promise<Bill[]> {
  return (await c.db.all<Omit<Bill, "age"> & Record<string, never>>(`select * from (select i.id, i.n, i.patient, p.name, p.no, i.date, i.credit, i.cancelled, i.reason, ${TOTAL} as total, ${PAID} as paid, ${DUE} as due,
    (select string_agg(l.label || case when l.qty > 1 then ' × ' || l.qty else '' end, ', ' order by l.id) from lines l where l.invoice = i.id) as what from invoices i join patients p on p.id = i.patient) where ${where}`, ...p))
    .map((b) => ({ ...b, age: daysFrom(b.date, c.now.date) }));
}
export const duesOf = async (c: Ctx, p: Id): Promise<number> => (await bills(c, "patient = ? and due > 0", p)).reduce((t, b) => t + b.due, 0);
/** Money a patient paid ahead and has not used yet. */
export const advance = async (c: Ctx, p: Id): Promise<number> => {
  const a = (await c.db.get<{ n: number }>("select coalesce(sum(paise), 0) n from payments where patient = ? and invoice is null", p))?.n ?? 0;
  return a - ((await c.db.get<{ n: number }>("select coalesce(sum(paise), 0) n from payments where patient = ? and mode = 'Advance'", p))?.n ?? 0);
};

/** Makes a bill with the next number. The numbers run on without gaps, and a cancelled bill keeps its own. */
export async function bill(c: Ctx, p: Id, lines: NewLine[]): Promise<string> {
  if (!lines.length) no("Add something to the bill.");
  const n = ((await c.db.get<{ n: number }>("select coalesce(max(n), 0) n from invoices"))?.n ?? 0) + 1, id = `INV-${String(n).padStart(4, "0")}`;
  await c.db.run("insert into invoices (id, n, patient, date, at, by) values (?,?,?,?,?,?)", id, n, p, c.now.date, c.now.at, c.me.id);
  for (const l of lines) {
    if (l.discount < 0 || l.discount > l.qty * l.paise) no("The discount is larger than the price.");
    await c.db.run("insert into lines (invoice, kind, ref, label, qty, paise, discount, gst) values (?,?,?,?,?,?,?,?)", id, l.kind, l.ref, l.label, l.qty, l.paise, l.discount, l.gst);
  }
  // Reception calls after a week, unless it is paid by then. The tenant doctor's patients never get a bill of the clinic.
  if (lines.some((l) => l.qty * l.paise > l.discount) && await c.db.get("select 1 from patients where id = ? and tenant is null", p)) await call(c.db, p, "due", `Bill ${id} is not paid yet`, addDays(c.now.date, 7), id);
  return id;
}
/** Paid, cancelled or written down: nobody needs to call about this bill any more. */
async function settled(c: Ctx, id: string): Promise<void> { if ((await get(c, id)).due <= 0) await uncall(c.db, "due", id); }

// ---------- calls before something ends ----------
/** A call 30 days before a package ends, or 7 days before a short one ends. An older one makes room for it. */
async function packCall(db: Db, id: Id, today = ""): Promise<void> {
  const k = await db.get<{ patient: number; name: string; sold: string; expiry: string }>("select patient, name, sold, expiry from packs where id = ?", id);
  // Nobody calls today about a package that just got more time.
  if (k) await call(db, k.patient, "pack", `${k.name}: ends on ${dmy(k.expiry)}`, addDays(k.expiry, daysFrom(k.sold, k.expiry) < 40 || addDays(k.expiry, -30) <= today ? -7 : -30), String(id));
}
/** To call after a session of a package was used or given back. The call goes with the last session, and comes back with it. */
export async function packUsed(db: Db, id: Id): Promise<void> {
  const k = await db.get<{ closed: string | null; n: number }>("select k.closed, k.total - (select count(*) from pack_uses u where u.pack = k.id and u.reversed is null) as n from packs k where k.id = ?", id);
  if (!k || k.closed || k.n <= 0) await uncall(db, "pack", String(id));
  else if (!await db.get("select 1 from follows where kind = 'pack' and ref = ?", String(id))) await packCall(db, id);
}
export const memberCall = async (c: { db: Db }, m: { id: Id; patient: Id; name: string }, to: string): Promise<unknown> => await call(c.db, m.patient, "member", `${m.name} membership is paid until ${dmy(to)}`, addDays(to, -7), String(m.id));
const pay = async (c: Ctx, p: Id, invoice: string | null, paise: number, mode: string, reason = "") =>
  await c.db.run("insert into payments (invoice, patient, paise, mode, date, time, by, reason) values (?,?,?,?,?,?,?,?)", invoice, p, paise, mode, c.now.date, c.now.min, c.me.id, reason);
async function get(c: Ctx, id: string): Promise<Bill> { return (await bills(c, "id = ?", id))[0] ?? no("That bill was not found.", 404); }

export async function billable(c: Ctx, i: In) {
  const p = await patient(c, int(i, "patient", "Choose the patient first."));
  if (p.active !== 1) no(`${p.name} is not an active patient.`);
  if (p.tenant !== null) no("The tenant doctor bills this patient.");
  return p;
}
/** The money of one day. `cash` is what should lie in the till, `out` what was paid out of it. */
export async function closing(c: Ctx, on: string) {
  const modes = Object.fromEntries(MODES.map((m) => [m, 0])) as Record<string, number>;
  for (const r of await c.db.all<{ mode: string; n: number }>("select mode, sum(paise) n from payments where date = ? and mode <> 'Advance' group by mode", on)) modes[r.mode] = r.n;
  const billed = (await c.db.get<{ n: number }>(`select coalesce(sum(${TOTAL} - i.credit), 0) n from invoices i where i.date = ? and i.cancelled is null`, on))?.n ?? 0;
  const refunds = -((await c.db.get<{ n: number }>("select coalesce(sum(paise), 0) n from payments where date = ? and paise < 0 and mode <> 'Advance'", on))?.n ?? 0);
  // What the owner wrote down as paid out in cash is not in the till any more. Rent that came in as cash is.
  const out = (await c.db.get<{ n: number }>("select coalesce(sum(case when kind = 'rent' then -paise else paise end), 0) n from expenses where date = ? and mode = 'Cash' and cancelled is null", on))?.n ?? 0;
  return { cash: (modes["Cash"] ?? 0) - out, out, date: on, modes, billed, refunds, collected: Object.values(modes).reduce((a, b) => a + b, 0) };
}

export const billGets = {
  money: door("money", async (c, i) => {
    const on = isDate(i["date"]) ? i["date"] : c.now.date, open = await bills(c, "due > 0 order by date desc, due desc");
    const shut = await c.db.get<{ counted: number; expected: number; by: string; at: string; note: string }>("select k.counted, k.expected, u.name as by, k.at, k.note from closings k join users u on u.id = k.by where k.date = ?", on) ?? null;
    return { ...await closing(c, on), closed: shut, open, dues: open.reduce((t, b) => t + b.due, 0), made: await bills(c, "date = ? order by n desc", on),
      payments: await c.db.all<{ id: number; invoice: string | null; name: string; paise: number; mode: string; time: number; who: string }>("select y.id, y.invoice, p.name, y.paise, y.mode, y.time, u.name as who from payments y join patients p on p.id = y.patient join users u on u.id = y.by where y.date = ? order by y.id desc", on) };
  }),
  bill: door("money", async (c, i) => {
    const b = await get(c, str(i, "id", 20)), s = await settings(c.db);
    const lines = (await c.db.all<{ id: number; kind: string; label: string; qty: number; paise: number; discount: number; gst: number | null }>("select * from lines where invoice = ? order by id", b.id))
      .map((l) => { const net = l.qty * l.paise - l.discount; return { ...l, net, tax: l.gst ? Math.round(s.gstIncluded ? (net * l.gst) / (10_000 + l.gst) : 0) : 0 }; });
    return {
      ...b, lines, advance: await advance(c, b.patient), unset: lines.some((l) => l.gst === null), goods: lines.some((l) => l.kind === "product"),
      payments: await c.db.all<{ id: number; paise: number; mode: string; date: string; time: number; reason: string; who: string }>("select y.*, u.name as who from payments y join users u on u.id = y.by where y.invoice = ? order by y.id", b.id),
      by: (await c.db.get<{ name: string }>("select u.name from invoices i join users u on u.id = i.by where i.id = ?", b.id))?.name ?? "",
      clinic: { name: s.clinic, address: s.address, phone: s.phone, gstin: s.gstin },
      doctor: (await c.db.get<{ s: string }>("select u.name || case when d.reg <> '' then ', Reg. no. ' || d.reg else '' end as s from appts a join doctors d on d.id = a.doctor join users u on u.id = d.id where a.invoice = ?", b.id))?.s ?? "",
    };
  }),
  /** Everything that can go on a new bill. */
  catalogue: door("money", async (c) => ({
    services: (await services(c.db)).filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, paise: s.paise })),
    products: (await items(c, "active = 1 and kind <> 'Consumable'")).map((i) => ({ id: i.id, name: i.name, paise: i.paise, usable: i.usable, kind: i.kind })),
    plans: await c.db.all<{ id: number; name: string; sessions: number; paise: number; days: number; service: number }>("select * from plans where active = 1 order by name"),
    members: (await c.db.all<{ id: number; name: string; paise: number; discount: number; includes: string }>("select * from member_plans where active = 1 order by paise")).map((m) => ({ ...m, includes: list<{ service: number; qty: number }>(m.includes) })),
    limit: can(c, "owner") ? 100 : (await settings(c.db)).staffDiscount,
  })),
  packages: door("money", async (c) => (await c.db.all<{ id: number; patient: number; person: string; mobile: string; name: string; total: number; used: number; expiry: string; closed: string | null; paise: number }>(`select k.*, p.name as person, p.mobile, (select count(*) from pack_uses u where u.pack = k.id and u.reversed is null) as used from packs k join patients p on p.id = k.patient join invoices i on i.id = k.invoice where i.cancelled is null and k.closed is null order by k.expiry`))
    .map((k) => ({ ...k, left: k.total - k.used, days: daysFrom(c.now.date, k.expiry) })).filter((k) => k.left > 0)),
  members: door("money", async (c) => {
    const rows = await c.db.all<{ id: number; patient: number; person: string; plan: string; status: string; since: string; paid_from: string; paid_to: string; paise: number; includes: string }>("select m.*, p.name as person, l.name as plan, l.paise, l.includes from members m join patients p on p.id = m.patient join member_plans l on l.id = m.plan where m.status <> 'cancelled' order by m.paid_to"), all = await services(c.db);
    return await Promise.all(rows.map(async (m) => ({
      ...m, late: m.status === "active" && m.paid_to < c.now.date,
      uses: await Promise.all(list<{ service: number; qty: number }>(m.includes).map(async (x) => ({ name: all.find((s) => s.id === x.service)?.name ?? "", qty: x.qty, used: await usedOf(c.db, m as never, x.service) }))),
    })));
  }),
};

export const billActs = {
  /** A bill for a consultation, a treatment or products, made at the desk. */
  "bill.make": door("money", async (c, i) => {
    const p = await billable(c, i), raw = Array.isArray(i["lines"]) ? (i["lines"] as In[]) : [], limit = can(c, "owner") ? 100 : (await settings(c.db)).staffDiscount, out: NewLine[] = [], stock: { id: Id; qty: number }[] = [], allowed = new Map<Id, string>();
    if (!raw.length || raw.length > 30) no("Add something to the bill.");
    for (const l of raw) {
      const qty = int(l, "qty", "Choose how many."), discount = opt(l, "discount") ?? 0, ref = int(l, "ref", "Choose what to bill.");
      if (qty < 1 || qty > 999) no("Choose how many.");
      const kind = pick(l, "kind", ["service", "product"], "Choose what to bill.");
      const what = kind === "service" ? (await services(c.db)).find((s) => s.id === ref && s.active) : (await items(c, `active = 1 and id = ${ref}`))[0];
      if (!what) return no("Choose what to bill.");
      if (discount < 0 || discount > qty * what.paise) no("The discount is larger than the price.");
      if (discount * 100 > qty * what.paise * limit) no(`Your login can give at most ${limit}% off. Ask the owner.`, 403);
      if (kind === "product") {
        const it = (await items(c, `id = ${ref}`))[0] ?? no("Choose what to bill.");
        if (it.kind === "Consumable") no("Treatments use this up. It is not for sale.");
        const w = await saleWarning(c, it, p);
        // A yes is for one line and for the quantity that was asked. A doctor who sells decides alone.
        const over = w?.allowed && (allowed.has(w.allowed.ask) || qty > w.allowed.qty), alone = over && yes(i, "checked") && await reads(c, p);
        if (w?.allowed && over && !alone) no(`${w.allowed.by} allowed ${w.allowed.qty} × ${it.name}. Ask again for more.`);
        if (w?.allowed) allowed.set(w.allowed.ask, `${w.allowed.by} allowed ${it.name}`);
        else if (w && (w.stop || !yes(i, "checked"))) no(w.say);
        stock.push({ id: ref, qty });
      }
      out.push({ kind, ref, label: what.name, qty, paise: what.paise, discount, gst: what.gst });
    }
    const id = await bill(c, p.id, out), from: string[] = [];
    for (const x of stock) from.push(...await take(c, x.id, x.qty, "sale", `Sold to ${p.name}`, id));
    for (const ask of allowed.keys()) await c.db.run("update asks set used = ?, status = 'closed', closed = coalesce(closed, ?) where id = ?", id, c.now.at, ask);
    await log(c, "bill", `Made ${id} for ${p.name}: ${out.map((l) => `${l.qty} × ${l.label}`).join(", ")}${out.some((l) => l.discount) ? `, ${inr(out.reduce((t, l) => t + l.discount, 0))} off` : ""}${[...allowed.values()].map((x) => `. ${x}`).join("")}`, p.id);
    return { say: from.length ? `Taken from batch ${from.join(" and ")}. Bill ${id} is ready` : `Bill ${id} is ready`, id };
  }),
  "bill.pay": door("money", async (c, i) => {
    const b = await get(c, str(i, "id", 20)), paise = int(i, "paise", "Enter an amount above ₹0."), mode = pick(i, "mode", [...MODES, "Advance"], "Choose how it was paid.");
    if (b.cancelled) no("That bill is cancelled.");
    if (paise <= 0) no("Enter an amount above ₹0.");
    if (paise > b.due) no(`Only ${inr(b.due)} is due on this bill.`);
    if (mode === "Advance" && paise > await advance(c, b.patient)) no(`Only ${inr(await advance(c, b.patient))} was paid in advance.`);
    await pay(c, b.patient, b.id, paise, mode);
    await settled(c, b.id);
    await log(c, "pay", `Took ${inr(paise)} by ${mode} on ${b.id}`, b.patient);
    return { say: b.due === paise ? `${inr(paise)} received. ${b.id} is fully paid` : `${inr(paise)} received. ${inr(b.due - paise)} still due`, left: b.due - paise };
  }),
  "advance.take": door("money", async (c, i) => {
    const p = await billable(c, i), paise = int(i, "paise", "Enter an amount above ₹0."), mode = pick(i, "mode", MODES, "Choose how it was paid.");
    if (paise <= 0) no("Enter an amount above ₹0.");
    await pay(c, p.id, null, paise, mode, "Advance");
    await log(c, "advance", `Took ${inr(paise)} in advance by ${mode} from ${p.name}`, p.id);
    return { say: `${inr(paise)} is kept as an advance` };
  }),
  "advance.return": door("owner", async (c, i) => {
    const p = await patient(c, int(i, "patient")), paise = int(i, "paise", "Enter an amount above ₹0."), why = need(i, "why", "Give a reason first.", 3), mode = pick(i, "mode", MODES, "Choose how it goes back.");
    if (paise <= 0 || paise > await advance(c, p.id)) no(`Only ${inr(await advance(c, p.id))} was paid in advance.`);
    await pay(c, p.id, null, -paise, mode, why);
    await log(c, "refund", `Returned an advance of ${inr(paise)} to ${p.name}: ${why}`, p.id);
    return { say: `${inr(paise)} returned` };
  }),
  "bill.cancel": door("owner", async (c, i) => {
    const b = await get(c, str(i, "id", 20)), why = need(i, "why", "Give a reason first.", 3);
    if (b.cancelled) no("That bill is already cancelled.");
    const ks = await c.db.all<{ id: number; n: number }>("select k.id, (select count(*) from pack_uses u where u.pack = k.id and u.reversed is null) n from packs k where k.invoice = ?", b.id);
    if (ks.some((k) => k.n > 0)) no("Sessions of this package are used. Refund the unused part instead.");
    const goods = await c.db.get("select 1 from lines where invoice = ? and kind = 'product'", b.id);
    if (goods && typeof i["restock"] !== "boolean") no("Say whether the goods came back to the shelf.");
    if (b.paid > 0) await pay(c, b.patient, b.id, -b.paid, pick(i, "mode", MODES, `Choose how ${inr(b.paid)} goes back.`), why);
    await c.db.run("update invoices set cancelled = ?, reason = ?, cancelled_by = ? where id = ?", c.now.at, why, c.me.id, b.id);
    await c.db.run("update packs set closed = ? where invoice = ?", c.now.at, b.id);
    for (const k of ks) await uncall(c.db, "pack", String(k.id));
    for (const m of await c.db.all<{ id: number }>("select m.id from members m join lines l on l.kind = 'member' and l.ref = m.plan where l.invoice = ? and m.patient = ? and m.status <> 'cancelled'", b.id, b.patient)) await uncall(c.db, "member", String(m.id));
    if (ks.length) await attach(c.db, b.patient, c.now.date);
    await settled(c, b.id);
    await returned(c, b.id, `The bill is cancelled${b.paid > 0 ? `. Returned ${inr(b.paid)}` : ""}`);
    const back = goods && yes(i, "restock") ? await giveBack(c, b.id, `Returned, ${b.id} cancelled`) : 0;
    await log(c, "cancel", `Cancelled ${b.id}: ${why}${b.paid > 0 ? `. Returned ${inr(b.paid)}` : ""}${goods ? (back ? `. ${back} back in stock` : ". Goods not returned to stock") : ""}`, b.patient);
    return { say: `${b.id} is cancelled and keeps its number${b.paid > 0 ? `. Return ${inr(b.paid)}` : ""}` };
  }),
  /** Gives part of the money back. The bill stays, with a credit for the same amount. */
  "bill.refund": door("owner", async (c, i) => {
    const b = await get(c, str(i, "id", 20)), paise = int(i, "paise", "Enter an amount above ₹0."), why = need(i, "why", "Give a reason first.", 3), mode = pick(i, "mode", MODES, "Choose how it goes back.");
    if (b.cancelled) no("That bill is cancelled.");
    if (paise <= 0 || paise > b.paid) no(`Only ${inr(b.paid)} was paid on this bill.`);
    await pay(c, b.patient, b.id, -paise, mode, why);
    await c.db.run("update invoices set credit = credit + ? where id = ?", paise, b.id);
    await settled(c, b.id);
    await returned(c, b.id, `Returned ${inr(paise)}`);
    await log(c, "refund", `Refunded ${inr(paise)} on ${b.id}: ${why}`, b.patient);
    return { say: `${inr(paise)} refunded on ${b.id}` };
  }),

  // ---------- packages ----------
  "pack.sell": door("money", async (c, i) => {
    const p = await billable(c, i), l = await c.db.get<{ id: number; name: string; service: number; sessions: number; paise: number; days: number; gst: number | null }>("select * from plans where id = ? and active = 1", int(i, "plan", "Choose a package.")) ?? no("Choose a package.");
    const discount = opt(i, "discount") ?? 0, limit = can(c, "owner") ? 100 : (await settings(c.db)).staffDiscount;
    if (discount < 0 || discount * 100 > l.paise * limit) no(`Your login can give at most ${limit}% off. Ask the owner.`, 403);
    const id = await bill(c, p.id, [{ kind: "pack", ref: l.id, label: l.name, qty: 1, paise: l.paise, discount, gst: l.gst }]);
    const k = await c.db.run("insert into packs (patient, plan, name, service, total, paise, expiry, invoice, sold) values (?,?,?,?,?,?,?,?,?)", p.id, l.id, l.name, l.service, l.sessions, l.paise - discount, addDays(c.now.date, l.days), id, c.now.date);
    await packCall(c.db, k);
    // A visit that is booked already uses it, too. Otherwise the patient pays twice.
    await attach(c.db, p.id, c.now.date);
    await log(c, "pack", `Sold the package ${l.name} to ${p.name}, ${id}`, p.id);
    return { say: `${l.name} is ready. Take the payment on ${id}`, id };
  }),
  "pack.extend": door("owner", async (c, i) => {
    const k = await c.db.get<{ id: number; patient: number; name: string; expiry: string; closed: string | null }>("select * from packs where id = ?", int(i, "id")) ?? no("That package was not found.", 404), why = need(i, "why", "Give a reason first.", 3), to = i["to"];
    if (!isDate(to) || to <= k.expiry || k.closed) return no("Choose a later date.");
    await c.db.run("update packs set expiry = ? where id = ?", to, k.id);
    await packCall(c.db, k.id, c.now.date);
    await attach(c.db, k.patient, c.now.date);
    await log(c, "pack", `Extended the package ${k.name} from ${dmy(k.expiry)} to ${dmy(to)}: ${why}`, k.patient);
    return { say: "The package has more time" };
  }),
  /** Pays back what is left of a package: the money paid, less the sessions used at the package price. */
  "pack.refund": door("owner", async (c, i) => {
    const k = await c.db.get<{ id: number; patient: number; name: string; total: number; paise: number; invoice: string; closed: string | null; n: number }>("select k.*, (select count(*) from pack_uses u where u.pack = k.id and u.reversed is null) n from packs k where k.id = ?", int(i, "id")) ?? no("That package was not found.", 404);
    const why = need(i, "why", "Give a reason first.", 3), mode = pick(i, "mode", MODES, "Choose how it goes back."), b = await get(c, k.invoice), used = Math.round((k.paise * k.n) / k.total), back = Math.max(0, b.paid - used);
    if (k.closed || b.cancelled) no("This package is closed already.");
    if (k.n >= k.total) no("Every session is used.");
    if (back > 0) await pay(c, k.patient, b.id, -back, mode, why);
    // The rest of the bill is written down to the sessions that were used.
    await c.db.run("update invoices set credit = ? where id = ?", b.total - Math.max(used, b.paid - back), b.id);
    await c.db.run("update packs set closed = ? where id = ?", c.now.at, k.id);
    await uncall(c.db, "pack", String(k.id));
    await attach(c.db, k.patient, c.now.date);
    await settled(c, b.id);
    await returned(c, b.id, `The package is closed. Returned ${inr(back)}`);
    await log(c, "refund", `Closed the package ${k.name}: ${plural(k.n, "session")} used, ${inr(back)} returned: ${why}`, k.patient);
    return { say: `The package is closed. Return ${inr(back)}` };
  }),

  // ---------- memberships ----------
  "member.join": door("money", async (c, i) => {
    const p = await billable(c, i), l = await c.db.get<{ id: number; name: string; paise: number; gst: number | null }>("select * from member_plans where id = ? and active = 1", int(i, "plan", "Choose a plan.")) ?? no("Choose a plan.");
    if (await c.db.get("select 1 from members where patient = ? and status <> 'cancelled'", p.id)) no(`${p.name} has a membership already.`);
    const id = await bill(c, p.id, [{ kind: "member", ref: l.id, label: `${l.name} membership, 1 month`, qty: 1, paise: l.paise, discount: 0, gst: l.gst }]);
    const to = addDays(addMonth(c.now.date), -1), m = await c.db.run("insert into members (patient, plan, status, since, paid_from, paid_to) values (?, ?, 'active', ?, ?, ?)", p.id, l.id, c.now.date, c.now.date, to);
    await memberCall(c, { id: m, patient: p.id, name: l.name }, to);
    await log(c, "member", `${p.name} joined ${l.name}, ${id}`, p.id);
    return { say: `${p.name} is a member. Take the payment on ${id}`, id };
  }),
  "member.renew": door("money", async (c, i) => {
    const m = await theMember(c, i), from = m.paid_to >= c.now.date ? addDays(m.paid_to, 1) : c.now.date;
    if (m.status !== "active") no("Start the membership again first.");
    if (daysFrom(c.now.date, m.paid_to) > 14) no("It is paid already. Renew it closer to the end.");
    const id = await bill(c, m.patient, [{ kind: "member", ref: m.plan, label: `${m.name} membership, 1 month`, qty: 1, paise: m.paise, discount: 0, gst: m.gst }]);
    const to = addDays(addMonth(from), -1);
    await c.db.run("update members set paid_from = ?, paid_to = ? where id = ?", m.paid_to >= c.now.date ? m.paid_from : from, to, m.id);
    await memberCall(c, m, to);
    await log(c, "member", `Renewed ${m.name}, ${id}`, m.patient);
    return { say: `Renewed. Take the payment on ${id}`, id };
  }),
  "member.pause": door("money", async (c, i) => {
    const m = await theMember(c, i), on = m.status === "paused";
    // Days left when it paused are kept, and added again when it starts.
    const left = on ? Number(m.note) || 0 : Math.max(0, daysFrom(c.now.date, m.paid_to));
    await c.db.run("update members set status = ?, note = ?, paid_to = ? where id = ?", on ? "active" : "paused", on ? "" : String(left), on ? addDays(c.now.date, left) : m.paid_to, m.id);
    if (on) await memberCall(c, m, addDays(c.now.date, left)); else await uncall(c.db, "member", String(m.id));
    await log(c, "member", `${on ? "Started" : "Paused"} the ${m.name} membership`, m.patient);
    return { say: on ? `The membership runs again, ${plural(left, "day")} left` : `Paused. ${plural(left, "day")} are kept` };
  }),
  "member.cancel": door("money", async (c, i) => {
    const m = await theMember(c, i), why = need(i, "why", "Give a reason first.", 3);
    await c.db.run("update members set status = 'cancelled', note = ? where id = ?", why, m.id);
    await uncall(c.db, "member", String(m.id));
    await log(c, "member", `Cancelled the ${m.name} membership: ${why}`, m.patient);
    return { say: "The membership is cancelled" };
  }),

  // ---------- the end of the day ----------
  /** The counted cash beside what the app has. The same day can be counted again, and the record keeps both. */
  "till.close": door("money", async (c, i) => {
    const on = date(i, "date"), counted = int(i, "counted", "Write how much cash you counted."), note = str(i, "note", 300);
    if (counted < 0) no("Write how much cash you counted.");
    if (on > c.now.date) no("Choose today or an earlier day.");
    const old = await c.db.get<{ counted: number; at: string }>("select counted, at from closings where date = ?", on), expected = (await closing(c, on)).cash, off = counted - expected;
    if (old && old.at.slice(0, 10) !== c.now.date && !can(c, "owner")) no("This day was closed already. Ask the owner.", 403);
    await c.db.run("insert into closings (date, expected, counted, note, by, at) values (?,?,?,?,?,?) on conflict (date) do update set expected = excluded.expected, counted = excluded.counted, note = excluded.note, by = excluded.by, at = excluded.at", on, expected, counted, note, c.me.id, c.now.at);
    await c.db.run("update asks set status = 'closed', closed = ? where kind = 'cash' and ref = ? and status <> 'closed'", c.now.at, on);
    const say = off === 0 ? "" : `Counted ${inr(counted)}, the app has ${inr(expected)}. ${inr(Math.abs(off))} too ${off < 0 ? "little" : "much"}`;
    // The owner who counts knows it already.
    if (off !== 0 && !can(c, "owner")) await raise(c.db, c.now, { kind: "cash", by: c.me.id, role: "owner", say: [say, note].filter(Boolean).join(". "), ref: on });
    await log(c, "till", `${old ? `Counted the cash of ${dmy(on)} again, before it was ${inr(old.counted)}` : `Counted the cash of ${dmy(on)}`}: ${inr(counted)}, the app has ${inr(expected)}`);
    return { say: off === 0 ? "The cash is right. The day is closed" : `The day is closed. ${say}${can(c, "owner") ? "" : ". The owner knows"}`, off };
  }),
};
async function theMember(c: Ctx, i: In) {
  return await c.db.get<{ id: number; patient: number; plan: number; status: string; paid_from: string; paid_to: string; note: string; name: string; paise: number; gst: number | null }>("select m.*, l.name, l.paise, l.gst from members m join member_plans l on l.id = m.plan where m.id = ? and m.status <> 'cancelled'", int(i, "id")) ?? no("That membership was not found.", 404);
}
export { member, packs };
