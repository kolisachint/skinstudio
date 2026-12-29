import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { type Flag, FLAG } from "../core/words";
import { clock, dmy, inr, plural } from "../core/kit";
import { useApp, useGet, useNow, useOnce, useSend } from "./client";
import { Because, called, Chips, Choose, Count, Empty, Field, Form, Open, paise, percent, rupees, same, springy, Tick, Wait, whole } from "./bits";
import { Icon } from "./icons";

// The shelf: every item is a vial, and the level is what can really be used.

type I = { name: string; unit: string; usable: number; full: number; flags: Flag[] };
const mood = (i: I) => (i.flags.includes("low") || i.flags.includes("expired") ? "bad" : i.flags.length ? "soon" : "good");
function Vial({ i, big = false, play = true }: { i: I; big?: boolean; play?: boolean }) {
  return (
    <span className={`vial ${mood(i)} ${big ? "xl" : ""}`} aria-hidden="true"><i className="cap" /><i className="neck" /><span className="glass">
      <motion.span className="liquid" initial={play ? { y: "100%" } : false} animate={{ y: `${100 - Math.min(1, i.usable / i.full) * 92}%` }} transition={{ type: "spring", stiffness: 60, damping: 13 }}><svg viewBox="0 0 120 10" preserveAspectRatio="none"><path d="M0 10V5q15-5 30 0t30 0 30 0 30 0v5z" /></svg></motion.span><i className="shine" /></span></span>
  );
}
const LISTS = [["all", "Everything"], ["low", "Low"], ["d30", "30 days"], ["d60", "60 days"], ["d90", "90 days"], ["expired", "Expired"]] as const;
export function Shelf() {
  const { open, can } = useApp(), q = useGet("stock"), [show, setShow] = useState<string>("all"), intro = useOnce("shelf"), order: Flag[] = ["expired", "low", "d30", "d60", "d90"], rank = (i: I) => { const n = order.findIndex((f) => i.flags.includes(f)); return n < 0 ? 9 : n; };
  const has = (i: I) => show === "all" || i.flags.includes(show as Flag) || (show === "d60" && i.flags.includes("d30")) || (show === "d90" && (i.flags.includes("d30") || i.flags.includes("d60"))), list = (q.data ?? []).filter(has).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return (
    <>
      <div className="bar-top"><Chips from={LISTS} value={show as "all"} set={setShow} label="Which items" />{can("stockIn") && <button className="btn" onClick={() => open({ kind: "stockin" })}><Icon n="plus" />Stock in</button>}</div>
      <Wait q={q}><div className="shelf" data-part="Shelf">{list.map((i, n) => (
        <motion.button layout key={i.id} className="jar" initial={intro ? { opacity: 0, y: -40 } : false} animate={{ opacity: 1, y: 0 }} transition={{ ...springy, delay: intro ? n * 0.03 : 0 }} whileTap={{ scale: 0.95 }} onClick={() => open({ kind: "item", id: i.id })}>
          <Vial i={i} play={intro} /><b>{i.name}</b><span><Count value={i.usable} /> {i.unit}{i.usable === 1 ? "" : "s"}</span><em className={i.flags[0] ?? "fine"}>{i.flags[0] ? FLAG[i.flags[0]] : "Good"}</em>{i.order && <small>{i.order.ordered ? "Ordered" : "Asked for"}</small>}</motion.button>))}</div>
        {list.length === 0 && <Empty>{q.data?.length ? "Nothing in this list." : "No items yet. The owner adds the first one."}</Empty>}
        {can("owner") && <button className="btn ghost below" onClick={() => open({ kind: "itemedit" })}><Icon n="plus" size={20} />New item</button>}</Wait>
    </>
  );
}
export function ItemPanel({ id }: { id: number }) {
  const app = useApp(), { can, open } = app, q = useGet("item", { id }), i = q.data, [sure, setSure] = useState(0), [batch, setBatch] = useState(""), [qty, setQty] = useState(""), [kind, setKind] = useState("waste"), [log, setLog] = useState(false), [busy, run] = useSend(), waits = useGet(can("owner") ? "asks" : null).data?.waiting.find((a) => a.kind === "order" && a.item === id);
  if (!i) return <Wait q={q}>{null}</Wait>;
  const n = /^-?\d+$/.test(qty.trim()) ? Number(qty) : null;
  // Someone asked already, or it is on its way: then there is nothing to ask again.
  const low = i.flags.includes("low"), order = can("owner") ? (low || i.order) && !i.order?.ordered && <button className="btn" disabled={busy || Boolean(i.order && !waits)} onClick={() => run(() => (waits ? app.do("ask.answer", { id: waits.id, yes: true }) : app.do("ask.order", { item: id })))}>Mark it as ordered</button> : !i.order && <Open quiet={!low} to={{ kind: "ask", what: "order", item: id, about: `${i.name}, ${plural(i.usable, i.unit)} left`, back: { kind: "item", id } }}>Ask the owner to order</Open>, first = Boolean(order) && (low || can("owner"));
  return (
    <>
      <div className="hero"><Vial i={i} big /><div><h2>{i.name}</h2><p>{plural(i.usable, i.unit)} you can use.<br />Order more at {i.reorder}.{i.kind !== "Consumable" && <><br />Sells for {inr(i.paise)}.</>}</p></div></div>
      {i.contains.length > 0 && <p className="hush">Contains {i.contains.join(", ").toLowerCase()}.</p>}
      {i.order && <p className="row pay"><span><b>{i.order.ordered ? `Ordered on ${dmy(i.order.at)}` : `Asked by ${called(i.order.by)}`}</b><span>{i.order.ordered ? "New stock ends this by itself." : `${dmy(i.order.at)}. ${waits?.say ? `${waits.say.replace(/\.$/, "")}. ` : ""}${can("owner") ? "Mark it once it is ordered." : "The owner has the request."}`}</span></span></p>}
      <ul className="layers" data-part="Batches"><AnimatePresence initial={false}>{i.batches.map((b) => <motion.li layout key={b.id} className={b.dead ? "dead" : b.id === i.first ? "next" : ""} exit={{ opacity: 0, y: 40 }}><span><b>Batch {b.no}</b><span>{b.dead ? "Expired" : "Expires"} {dmy(b.expiry)}</span></span><strong><Count value={b.qty} /></strong>{b.dead ? (can("owner") ? <button className="btn small" onClick={() => { if (sure !== b.id) setSure(b.id); else void app.do("stock.out", { batch: b.id, kind: "expired" }); }}>{sure === b.id ? "Yes, write off" : "Write off"}</button> : <em>Owner writes off</em>) : <em>{b.id === i.first ? "Goes first" : "After"}</em>}</motion.li>)}</AnimatePresence></ul>
      {i.batches.length === 0 && <Empty>Nothing on the shelf.</Empty>}
      <div className="stack">{order}{i.kind === "Consumable" ? <Empty>Treatments use this up. Finishing a session takes it off by itself.</Empty> : can("money") && <button className={`btn ${first ? "ghost" : ""}`} disabled={i.usable === 0} onClick={() => open({ kind: "sell", item: id })}>Sell it</button>}
        <div className="two">{can("stockIn") && <Open to={{ kind: "stockin", item: id }}>Stock in</Open>}{can("owner") && <Open to={{ kind: "itemedit", id }}>Change item</Open>}</div>
        {can("owner") && i.batches.some((b) => !b.dead) && <Because ask="Wasted, or the count is wrong" go="Save" off={!batch || !n} send={async (why) => { if (await app.do("stock.out", { batch: Number(batch), kind, qty: n, why })) { setQty(""); setBatch(""); } }}><Chips from={[["waste", "Wasted"], ["adjust", "Correct the count"]] as const} value={kind as "waste"} set={setKind} label="What happened" /><Choose label="Batch" value={batch} set={setBatch} none="Choose a batch" from={i.batches.filter((b) => !b.dead).map((b) => [String(b.id), `${b.no}, ${b.qty} there`])} /><Field label={kind === "waste" ? "How many were wasted" : "Add or take away, for example -2"} value={qty} set={setQty} /></Because>}</div>
      <button className="link" onClick={() => open({ kind: "ask", item: id, about: i.name, back: { kind: "item", id } })}>Ask a colleague about this</button>
      {i.moves.length > 0 && <details className="fold" open={log} onToggle={(e) => setLog(e.currentTarget.open)}><summary>Every move</summary><div className="rows">{i.moves.map((m) => <div className="row" key={m.id}><span><b>{m.why}</b><span>{dmy(m.date)}, {clock(m.time)}, batch {m.no}, {m.who}</span></span><strong>{m.qty > 0 ? `+${m.qty}` : m.qty}</strong></div>)}</div></details>}
    </>
  );
}
export function StockIn({ item }: { item?: number | undefined }) {
  const app = useApp(), all = useGet("stock").data ?? [], now = useNow().date, [id, setId] = useState(item ? String(item) : ""), [f, setF] = useState({ no: "", expiry: "", qty: "", cost: "", supplier: "" }), [busy, run] = useSend(), s = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v }), it = all.find((x) => String(x.id) === id);
  return <Form title="Stock in" busy={busy} go="Put on the shelf" send={() => run(async () => { if (await app.do("stock.in", { item: Number(id) || null, no: f.no, expiry: f.expiry, qty: whole(f.qty), cost: paise(f.cost), supplier: f.supplier })) app.open({ kind: "item", id: Number(id) }); })}>
    <Choose label="Item" value={id} set={setId} none="Choose an item" from={all.map((x) => [String(x.id), x.name])} /><Field label="Supplier" value={f.supplier} set={s("supplier")} /><Field label="Batch number" value={f.no} set={s("no")} />
    <Field label="Expiry date" type="date" value={f.expiry} set={s("expiry")} />{f.expiry && f.expiry <= now && <p className="warn">This batch has expired. Do not take it in.</p>}
    <div className="pair"><Field label={it ? `How many ${it.unit}s` : "How many"} inputMode="numeric" value={f.qty} set={s("qty")} /><Field label="Cost of one, in rupees" inputMode="decimal" value={f.cost} set={s("cost")} /></div></Form>;
}
const KINDS = ["Medicine", "Consumable", "Retail"] as const;
export function ItemEdit({ id }: { id?: number | undefined }) {
  const app = useApp(), q = useGet(id ? "item" : null, { id }), i = q.data;
  if (id && !i) return <Wait q={q}>{null}</Wait>;
  return <ItemForm key={id ?? 0} id={id} old={i} app={app} />;
}
function ItemForm({ id, old, app }: { id: number | undefined; old: ReturnType<typeof useGet<"item">>["data"]; app: ReturnType<typeof useApp> }) {
  const [kind, setKind] = useState<string>(old?.kind ?? "Retail"), [on, setOn] = useState(true), [busy, run] = useSend(), [f, setF] = useState({ name: old?.name ?? "", unit: old?.unit ?? "", reorder: String(old?.reorder ?? 5), full: String(old?.full ?? 20), buy: old ? rupees(old.buy) : "", paise: old ? rupees(old.paise) : "", contains: old?.contains.join(", ") ?? "", potency: old?.potency ?? "", form: old?.form ?? "", dose: old?.dose ?? "", gst: old?.gst === null || old?.gst === undefined ? "" : String(old.gst / 100) }), s = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return <Form title={id ? `Change ${old?.name}` : "New item"} busy={busy} go="Save" send={() => run(async () => { if (await app.do("item.save", { ...(id ? { id } : {}), name: f.name, kind, unit: f.unit, reorder: whole(f.reorder), full: whole(f.full), buy: paise(f.buy) ?? 0, paise: paise(f.paise) ?? 0, contains: f.contains.split(",").map((x) => x.trim()).filter(Boolean), potency: f.potency, form: f.form, dose: f.dose, gst: percent(f.gst), active: on })) app.close(); })}>
    <Field label="Name" value={f.name} set={s("name")} /><Chips from={same(KINDS)} value={kind as "Retail"} set={setKind} label="Kind" />{kind === "Medicine" && <p className="hush">Sold only to patients with a current prescription for it.</p>}
    <div className="pair"><Field label="Unit" value={f.unit} set={s("unit")} placeholder="tube" /><Field label="Order more at" inputMode="numeric" value={f.reorder} set={s("reorder")} /></div><div className="pair"><Field label="A full shelf holds" inputMode="numeric" value={f.full} set={s("full")} /><Field label="GST rate, %" inputMode="decimal" value={f.gst} set={s("gst")} placeholder="Not set" /></div>
    <div className="pair"><Field label="Purchase price, ₹" inputMode="decimal" value={f.buy} set={s("buy")} /><Field label="Selling price, ₹" inputMode="decimal" value={f.paise} set={s("paise")} /></div><p className="hush">Confirm GST rates with your CA.</p>
    <Field label="Contains, for the allergy check" value={f.contains} set={s("contains")} placeholder="Lactose, Fragrance" />{kind !== "Consumable" && <Field label="Usual way to use it" value={f.dose} set={s("dose")} />}{kind === "Medicine" && <div className="pair"><Field label="Potency" value={f.potency} set={s("potency")} /><Field label="Form" value={f.form} set={s("form")} /></div>}
    {id && <Tick on={on} set={setOn}>In use</Tick>}</Form>;
}
