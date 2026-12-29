import { can, type Ctx, door, log, patient, reads, settings, type PRow, seesAllergies, visitSql } from "./access";
import { addDays, type Db, date, daysFrom, type Id, type In, int, list, need, no, opt, pick, plural, str, strs } from "./kit";
import { arrived, orders } from "./asks";
import { FLAG, type Flag } from "./words";

// Stock by batch. The earliest expiry goes first, expired stock is blocked, and every move is written down.

export interface Batch { id: number; no: string; expiry: string; qty: number; supplier: string; cost: number; received: string }
export interface Item { id: number; name: string; kind: string; unit: string; reorder: number; full: number; buy: number; paise: number; contains: string[]; potency: string; form: string; dose: string; gst: number | null; active: boolean; usable: number; flags: Flag[]; soonest: number | null }

export async function items(c: Ctx, where = "true"): Promise<Item[]> {
  const all = await c.db.all<{ item: number; expiry: string; qty: number }>("select item, expiry, qty from batches where qty > 0");
  return (await c.db.all(`select * from items where ${where} order by lower(name)`)).map((r) => {
    const mine = all.filter((b) => b.item === r["id"]), good = mine.filter((b) => b.expiry >= c.now.date), usable = good.reduce((t, b) => t + b.qty, 0);
    const soonest = good.length ? Math.min(...good.map((b) => daysFrom(c.now.date, b.expiry))) : null, flags: Flag[] = [];
    if (mine.length > good.length) flags.push("expired");
    if (usable <= (r["reorder"] as number)) flags.push("low");
    if (soonest !== null && soonest <= 90) flags.push(soonest <= 30 ? "d30" : soonest <= 60 ? "d60" : "d90");
    return { ...(r as unknown as Item), contains: list<string>(r["contains"]), active: r["active"] === 1, usable, flags, soonest };
  });
}
const move = async (c: Ctx, item: Id, batch: Id, qty: number, kind: string, why: string, ref: string | null = null) =>
  await c.db.run("insert into moves (item, batch, qty, kind, why, date, time, by, ref) values (?,?,?,?,?,?,?,?,?)", item, batch, qty, kind, why, c.now.date, c.now.min, c.me.id, ref);

/** Takes stock from the batch that expires first. Refuses when there is not enough that is still in date. */
export async function take(c: Ctx, item: Id, qty: number, kind: "sale" | "use", why: string, ref: string): Promise<string[]> {
  if (qty < 1 || qty > 9999) no("Choose how many.");
  const it = await c.db.get<{ name: string; unit: string }>("select name, unit from items where id = ?", item) ?? no("That item was not found.", 404);
  const good = await c.db.all<Batch & Record<string, never>>("select * from batches where item = ? and qty > 0 and expiry >= ? order by expiry, id", item, c.now.date), had = good.reduce((t, b) => t + b.qty, 0);
  if (had < qty) no(`Only ${plural(had, it.unit)} of ${it.name} can be used. Expired stock is blocked.`);
  let rest = qty;
  const from: string[] = [];
  for (const b of good) {
    if (rest === 0) break;
    const n = Math.min(rest, b.qty);
    await c.db.run("update batches set qty = qty - ? where id = ?", n, b.id);
    await move(c, item, b.id, -n, kind, why, ref);
    from.push(b.no);
    rest -= n;
  }
  return from;
}
/** Puts back what a bill took. */
export async function giveBack(c: Ctx, ref: string, why: string): Promise<number> {
  const out = await c.db.all<{ item: number; batch: number; n: number }>("select item, batch, -sum(qty) as n from moves where ref = ? group by item, batch having sum(qty) < 0", ref);
  for (const m of out) { await c.db.run("update batches set qty = qty + ? where id = ?", m.n, m.batch); await move(c, m.item, m.batch, m.n, "return", why, ref); }
  return out.reduce((t, m) => t + m.n, 0);
}

// ---------- allergies and medicine sales ----------
export const allergyIn = (p: { allergies: string }, contains: string[]): string[] => { const a = list<string>(p.allergies).map((x) => x.toLowerCase()); return contains.filter((x) => a.includes(x.toLowerCase())); };
/** Medicines go only to patients with a current prescription for them. */
export async function mayBuy(db: Db, c: Ctx, i: { id: number; kind: string }, p: Id): Promise<boolean> { return i.kind !== "Medicine" || (await holders(c, i.id)).has(p); }
/** Everyone with a current prescription for this medicine. */
async function holders(c: Ctx, item: Id): Promise<Set<Id>> {
  const from = addDays(c.now.date, -(await settings(c.db)).rxDays);
  return new Set((await c.db.all<{ patient: number; lines: string }>("select patient, lines from rx where replaced is null and at >= ?", from)).filter((x) => list<{ item?: number }>(x.lines).some((l) => l.item === item)).map((x) => x.patient));
}
/** What the seller must know. Reception is told to ask, not told the allergy. `stop` means the sale cannot go on. `allowed` is a doctor's yes to this one sale, today, up to `qty`. */
export async function saleWarning(c: Ctx, i: { id: number; name: string; kind: string; contains: string[] }, p: PRow): Promise<{ say: string; stop: boolean; allowed?: { ask: Id; by: string; qty: number } } | null> {
  if (!await mayBuy(c.db, c, i, p.id)) return { stop: true, say: `${i.name} is a medicine. ${p.name} has no prescription for it from the last ${(await settings(c.db)).rxDays} days.` };
  const hit = allergyIn(p, i.contains);
  if (!hit.length) return null;
  const ok = await c.db.get<{ id: number; name: string; ref: string }>("select a.id, a.ref, coalesce(d.short, u.name) as name from asks a join users u on u.id = a.taken left join doctors d on d.id = u.id where a.kind = 'sale' and a.yes = 1 and a.used is null and a.patient = ? and a.item = ? and substr(a.answered, 1, 10) = ? order by a.id", p.id, i.id, c.now.date);
  if (ok) { const qty = Number(ok.ref) || 1; return { say: `${ok.name} has allowed ${qty > 1 ? `${qty} for this sale, today` : "this sale once, today"}.`, stop: false, allowed: { ask: ok.id, by: ok.name, qty } }; }
  return await seesAllergies(c, p) ? { say: `${i.name} contains ${hit.join(" and ").toLowerCase()}. ${p.name} is allergic to it.`, stop: !await reads(c, p) } : { say: `Ask the doctor before you sell this to ${p.name}.`, stop: true };
}

const KINDS = ["Medicine", "Consumable", "Retail"] as const;
const money = (c: Ctx) => can(c, "owner");
/** What is in an item, beside the people who may buy it, would tell reception who is allergic to what. */
const inside = async (c: Ctx, i: { contains: string[] }): Promise<string[]> => (c.me.role !== "reception" || (await settings(c.db)).receptionAllergies ? i.contains : []);
export const stockGets = {
  stock: door("stock", async (c) => { const asked = await orders(c); return await Promise.all((await items(c, c.me.role === "reception" ? "active = 1 and kind <> 'Consumable'" : "active = 1")).map(async (i) => ({ ...i, contains: await inside(c, i), buy: money(c) ? i.buy : 0, order: asked.get(i.id) ?? null }))); }),
  item: door("stock", async (c, i) => {
    const it = (await items(c, `id = ${int(i, "id")}`))[0] ?? no("That item was not found.", 404);
    if (c.me.role === "reception" && it.kind === "Consumable") no("That item was not found.", 404);
    const batches = (await c.db.all<Batch & Record<string, never>>("select * from batches where item = ? and qty > 0 order by expiry, id", it.id)).map((b) => ({ ...b, dead: b.expiry < c.now.date, cost: money(c) ? b.cost : 0 }));
    // Treatment staff know today's treatment patients and nobody else, so the list says to them only what happened to the rest.
    const today = c.me.role === "staff" ? new Set((await c.db.all<{ id: number }>(`select a.id from appts a where ${visitSql(c)}`)).map((a) => `visit-${a.id}`)) : null;
    return { ...it, contains: await inside(c, it), buy: money(c) ? it.buy : 0, batches, first: batches.find((b) => !b.dead)?.id ?? null, order: (await orders(c)).get(it.id) ?? null,
      moves: can(c, "stockIn") ? (await c.db.all<{ id: number; qty: number; kind: string; why: string; date: string; time: number; no: string; who: string; ref: string | null }>("select m.id, m.ref, m.qty, m.kind, m.why, m.date, m.time, b.no, u.name as who from moves m join batches b on b.id = m.batch join users u on u.id = m.by where m.item = ? order by m.id desc limit 60", it.id)).map(({ ref, ...m }) => ({ ...m, why: !today ? m.why : m.kind === "sale" ? "Sold" : m.kind === "use" && !today.has(ref ?? "") ? "Used in a visit" : m.why })) : [] };
  }),
  /** The people this item can be sold to. */
  buyers: door("money", async (c, i) => {
    const it = (await items(c, `id = ${int(i, "id")}`))[0] ?? no("That item was not found.", 404);
    const ok = it.kind === "Medicine" ? await holders(c, it.id) : null, people = (await c.db.all<PRow>("select * from patients where active = 1 and tenant is null order by lower(name)")).filter((p) => !ok || ok.has(p.id));
    return await Promise.all(people.map(async (p) => ({ id: p.id, name: p.name, warn: allergyIn(p, it.contains).length ? await saleWarning(c, it, p) : null })));
  }),
};
function itemFields(i: In) {
  const n = (k: string, say: string) => { const v = int(i, k, say); return v < 0 ? no(say) : v; };
  return [need(i, "name", "Write the name.", 2), pick(i, "kind", KINDS, "Choose what kind of item this is."), need(i, "unit", "Write the unit, for example tube."), n("reorder", "Write when to order more."), Math.max(1, n("full", "Write how many a full shelf holds.")), n("buy", "Write the purchase price."), n("paise", "Write the selling price."), JSON.stringify(strs(i, "contains")), str(i, "potency", 20), str(i, "form", 40), str(i, "dose")] as const;
}
export const stockActs = {
  "item.save": door("owner", async (c, i) => {
    const id = opt(i, "id"), f = itemFields(i), gst = opt(i, "gst");
    if (gst !== null && (gst < 0 || gst > 4000)) no("Write a GST rate between 0 and 40.");
    if (id === null) await c.db.run("insert into items (name, kind, unit, reorder, full, buy, paise, contains, potency, form, dose, gst) values (?,?,?,?,?,?,?,?,?,?,?,?)", ...f, gst);
    else await c.db.run("update items set name=?, kind=?, unit=?, reorder=?, full=?, buy=?, paise=?, contains=?, potency=?, form=?, dose=?, gst=?, active=? where id=?", ...f, gst, i["active"] === false ? 0 : 1, id);
    await log(c, "item", `${id === null ? "Added" : "Changed"} the item ${f[0]}`);
    return { say: `${f[0]} is saved` };
  }),
  "stock.in": door("stockIn", async (c, i) => {
    const it = await c.db.get<{ id: number; name: string; unit: string }>("select * from items where id = ? and active = 1", int(i, "item", "Choose an item.")) ?? no("Choose an item.");
    const qty = int(i, "qty", "Write how many came."), exp = date(i, "expiry", "Choose the expiry date."), no_ = need(i, "no", "Write the batch number.");
    if (qty < 1 || qty > 100_000) no("Write how many came.");
    if (exp <= c.now.date) no("This batch has expired. Do not take it in.");
    const same = await c.db.get<{ id: number }>("select id from batches where item = ? and no = ? and expiry = ?", it.id, no_, exp);
    const cost = opt(i, "cost") ?? 0, supplier = need(i, "supplier", "Write the supplier.", 2);
    const batch = same?.id ?? await c.db.run("insert into batches (item, no, expiry, qty, supplier, cost, received) values (?,?,?,0,?,?,?)", it.id, no_, exp, supplier, Math.max(0, cost), c.now.date);
    await c.db.run("update batches set qty = qty + ? where id = ?", qty, batch);
    await move(c, it.id, batch, qty, "in", `From ${supplier}`);
    await arrived(c, it.id);
    await log(c, "stockIn", `Took in ${qty} × ${it.name}, batch ${no_}`);
    return { say: `${plural(qty, it.unit)} of ${it.name} added` };
  }),
  "stock.out": door("owner", async (c, i) => {
    const kind = pick(i, "kind", ["expired", "waste", "adjust"], "Choose why."), b = await c.db.get<{ id: number; item: number; no: string; expiry: string; qty: number; name: string }>("select b.*, i.name from batches b join items i on i.id = b.item where b.id = ?", int(i, "batch")) ?? no("That batch was not found.", 404);
    if (kind === "expired" && b.expiry >= c.now.date) no("This batch has not expired.");
    const by = kind === "expired" ? -b.qty : int(i, "qty", "Write how many."), why = kind === "expired" ? "Expired, written off" : need(i, "why", "Give a reason first.", 3);
    const change = kind === "waste" ? -Math.abs(by) : by;
    if (change === 0) no("Write how many.");
    if (b.qty + change < 0) no(`Only ${b.qty} are in this batch.`);
    await c.db.run("update batches set qty = qty + ? where id = ?", change, b.id);
    await move(c, b.item, b.id, change, kind, why);
    await log(c, "stock", `${kind === "expired" ? "Wrote off" : kind === "waste" ? "Wasted" : "Adjusted"} ${change} × ${b.name}, batch ${b.no}: ${why}`);
    return { say: kind === "expired" ? `Batch ${b.no} is written off` : `Batch ${b.no} now has ${b.qty + change}` };
  }),
};
export { patient };
