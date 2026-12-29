import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { MODES } from "../core/words";
import { addDays, clock, dmy, inr, plural } from "../core/kit";
import { type Panel, useApp, useGet, useNow, useOnce, useSend } from "./client";
import { Area, Back, Because, called, Chips, Count, Days, Empty, Face, Field, Form, minute, Open, paise, rupees, same, springy, useNarrow, Wait, Who } from "./bits";
import { Request, stand } from "./asks";
import { Icon } from "./icons";
import { Ring } from "./people";
import { printPage } from "./print";

// The till: what came in today, what is still open, and every bill.

export function Till() {
  const { open } = useApp(), now = useNow().date, [on, setOn] = useState(now), q = useGet("money", { date: on }), g = q.data, intro = useOnce("till"), narrow = useNarrow(), [all, setAll] = useState(false);
  if (!g) return <Wait q={q}>{null}</Wait>;
  const top = Math.max(1, ...Object.values(g.modes)), open_ = all ? g.open : g.open.slice(0, 8);
  // On a phone the day closes where the payments end. A wide screen has room for it under the total.
  const end = g.closed ? <button className="row pay" onClick={() => open({ kind: "closeday", date: on })}><span><b>Closed by {called(g.closed.by)}, {when(g.closed.at, on)}</b><span>{differs(g.closed)}</span></span><Icon n="next" /></button> : <button className="btn ghost" onClick={() => open({ kind: "closeday", date: on })}><Icon n="lock" size={20} />Close the day</button>;
  return (
    <>
      <div className="bar-top till-top"><Days value={on} set={(d) => setOn(d > now ? now : d)} back={6} ahead={0} /><button className="btn" onClick={() => open({ kind: "sell" })}><Icon n="plus" />New bill</button></div>
      <div className="till">
        <section className="piles" data-part="Closing"><div className="big"><Count value={g.collected} money /><span>{on === now ? "collected today" : `collected on ${dmy(on)}`}, of {inr(g.billed)} billed{g.refunds > 0 ? `, ${inr(g.refunds)} returned` : ""}</span></div>
          <div className="cols">{MODES.map((m, i) => <div key={m}><b>{inr(g.modes[m] ?? 0)}</b><div className="col"><motion.i className={`m${i}`} initial={intro ? { scaleY: 0 } : false} animate={{ scaleY: Math.max(0, g.modes[m] ?? 0) / top }} transition={{ ...springy, delay: intro ? i * 0.07 : 0 }} /></div><span>{m === "Bank transfer" ? "Bank" : m}</span></div>)}</div>
          {!narrow && end}</section>
        <section className="owed" data-part="Dues"><h2>Still to collect <Count value={g.dues} money /></h2>
          <AnimatePresence initial={false}>{open_.map((i) => <motion.button layout key={i.id} className="tube" exit={{ opacity: 0, x: 200, scale: 0.8 }} whileTap={{ scale: 0.98 }} onClick={() => open({ kind: "bill", id: i.id })}>
            <motion.i initial={intro ? { scaleX: 0 } : false} animate={{ scaleX: i.total ? i.paid / (i.total - i.credit) : 0 }} transition={{ ...springy, delay: 0.1 }} /><Face name={i.name} /><span><b>{i.name}</b><span>{i.what}{i.age ? `, ${plural(i.age, "day")} old` : ", today"}</span></span><strong>{inr(i.due)}</strong></motion.button>)}</AnimatePresence>
          {g.open.length === 0 && <Empty>Nobody owes anything.</Empty>}{g.open.length > 8 && !all && <button className="btn ghost" onClick={() => setAll(true)}>All {g.open.length}</button>}</section>
        <section className="owed made" data-part="Bills of the day"><h2>Bills {on === now ? "today" : `of ${dmy(on)}`} <Count value={g.made.length} /></h2>
          <div className="rows">{g.made.map((b) => <button key={b.id} className={`row ${b.cancelled ? "struck" : ""}`} onClick={() => open({ kind: "bill", id: b.id })}><span><b>{b.name}</b><span>{b.id}, {b.what}</span></span><strong>{inr(b.total - b.credit)}</strong></button>)}{g.made.length === 0 && <Empty>No bills on this day.</Empty>}</div></section>
        <section className="owed made" data-part="Payments of the day"><h2>Payments</h2>
          <div className="rows">{g.payments.map((y) => <div key={y.id} className="row"><span><b>{y.name}</b><span>{clock(y.time)}, {y.mode}, {y.invoice ?? "advance"}, by {y.who}</span></span><strong>{inr(y.paise)}</strong></div>)}{g.payments.length === 0 && <Empty>No payments on this day.</Empty>}</div>{narrow && end}</section>
      </div>
    </>
  );
}

interface Closed { counted: number; expected: number; by: string; at: string; note: string }
const differs = (k: Closed): string => { const d = k.counted - k.expected; return d === 0 ? "The cash was right" : `${inr(Math.abs(d))} ${d > 0 ? "more" : "less"} than expected`; };
const when = (at: string, on: string): string => `${at.slice(0, 10) === on ? "" : `${dmy(at)}, `}${clock(minute(at))}`;
/** The end of the day: count the cash, compare, and print the closing. */
export function CloseDay({ date }: { date: string }) {
  const app = useApp(), now = useNow().date, q = useGet("money", { date }), g = q.data, [text, setText] = useState(""), [note, setNote] = useState(""), [again, setAgain] = useState(false), [busy, run] = useSend();
  if (!g) return <Wait q={q}>{null}</Wait>;
  const k = g.closed, cash = g.cash, counted = paise(text), off = counted === null ? 0 : counted - cash;
  if (k && !again) return <><h2>{date === now ? "Today is closed" : `${dmy(date)} is closed`}</h2>
    <p className="row pay"><span><b>Closed by {called(k.by)}, {when(k.at, date)}</b><span>{differs(k)}</span></span></p>
    <dl className="facts"><div><dt>Cash counted</dt><dd>{inr(k.counted)}</dd></div><div><dt>Cash in the app</dt><dd>{inr(k.expected)}</dd></div>{k.note && <div><dt>Note</dt><dd>{k.note}</dd></div>}</dl>
    {cash !== k.expected && <p className="warn">Cash has changed since the closing. The app has {inr(cash)} now. Count it again.</p>}
    <button className="btn" onClick={() => printPage(<div className="rxprint"><h1>Closing of {dmy(date)}</h1><table><tbody>{MODES.map((m) => <tr key={m}><td>{m}</td><td>{inr(g.modes[m] ?? 0)}</td></tr>)}<tr><th>Collected</th><th>{inr(g.collected)}</th></tr><tr><td>Billed</td><td>{inr(g.billed)}</td></tr><tr><td>Returned</td><td>{inr(g.refunds)}</td></tr>{g.out !== 0 && <tr><td>{g.out > 0 ? "Cash paid out" : "Cash in without a bill"}</td><td>{inr(Math.abs(g.out))}</td></tr>}<tr><th>Cash counted</th><th>{inr(k.counted)}</th></tr><tr><td>Difference</td><td>{differs(k)}</td></tr></tbody></table>{k.note && <p>{k.note}</p>}<p>Closed by {k.by}, {dmy(k.at)}, {clock(minute(k.at))}</p><p className="sign">Counted and signed</p></div>, "A5")}><Icon n="print" size={20} />Print the closing</button>
    {(k.at.slice(0, 10) === now || app.can("owner")) && <button className="btn ghost" onClick={() => { setText(""); setNote(k.note); setAgain(true); }}>Count again</button>}</>;
  return <Form title={date === now ? "Close the day" : `Close ${dmy(date)}`} busy={busy} go="Close the day" off={counted === null} send={() => run(async () => { if (await app.do("till.close", { date, counted, note })) setAgain(false); })}>
    <Field label="Cash you counted, in rupees" inputMode="decimal" value={text} set={setText} autoFocus hint="Count the drawer first. The app then shows what it expects." />
    {counted !== null && <div role="status"><dl className="facts"><div><dt>The app expects</dt><dd>{inr(cash)}</dd></div>{g.out !== 0 && <div><dt>{g.out > 0 ? "Already taken off for cash paid out" : "Cash that came in without a bill"}</dt><dd>{inr(Math.abs(g.out))}</dd></div>}<div><dt>Difference</dt><dd>{off === 0 ? "None" : `${inr(Math.abs(off))} ${off > 0 ? "more" : "less"}`}</dd></div></dl></div>}
    {counted !== null && off !== 0 && <Area label="What can explain it? (optional)" value={note} set={setNote} {...(app.can("owner") ? {} : { hint: "The owner gets a message about the difference." })} />}</Form>;
}

/** One bill: take money with the gauge, print it, or cancel and refund with a reason. */
export function BillPanel({ id, back: from }: { id: string; back?: Panel | undefined }) {
  const app = useApp(), { can, me } = app, q = useGet("bill", { id }), b = q.data, [text, setText] = useState<string | null>(null), [mode, setMode] = useState<string>("UPI"), [done, setDone] = useState(false), [back, setBack] = useState(""), [out, setOut] = useState<string>("UPI"), [shelf, setShelf] = useState<boolean | null>(null), [busy, run] = useSend(), asks = useGet("asks").data;
  if (!b) return <Wait q={q}>{null}</Wait>;
  const net = b.total - b.credit, amount = text ?? rupees(b.due), p = paise(amount), bad = p === null || p <= 0 ? "Enter an amount above ₹0." : p > b.due ? `Only ${inr(b.due)} is due.` : mode === "Advance" && p > b.advance ? `Only ${inr(b.advance)} was paid in advance.` : "", share = net ? Math.min(1, (b.paid + (done || bad || p === null || b.due === 0 ? 0 : p)) / net) : 1;
  const modes = [...MODES.map((m) => [m, m] as const), ...(b.advance > 0 ? [["Advance", `Advance, ${inr(b.advance)}`] as const] : [])];
  const paper = <div className="rxprint bill"><header><h1>{b.clinic.name}</h1><p>{[b.clinic.address, b.clinic.phone].filter(Boolean).join(", ")}{b.clinic.gstin && <><br />GSTIN {b.clinic.gstin}</>}</p></header><p><b>{b.due > 0 ? "Bill" : "Bill and receipt"} {b.id}</b>{b.cancelled && <b> CANCELLED</b>}<br />Date: {dmy(b.date)}<br />{b.name}, {b.no}{b.doctor && <><br />{b.doctor}</>}</p><table><thead><tr><th>For</th><th>Qty</th><th>Price</th><th>Discount</th><th>GST</th><th>Total</th></tr></thead><tbody>{b.lines.map((l) => <tr key={l.id}><td>{l.label}</td><td>{l.qty}</td><td>{inr(l.paise)}</td><td>{l.discount ? inr(l.discount) : ""}</td><td>{l.gst === null ? "Not set" : `${l.gst / 100}%${l.tax ? `, ${inr(l.tax)}` : ""}`}</td><td>{inr(l.net)}</td></tr>)}</tbody></table>{b.credit > 0 && <p>Credit: {inr(b.credit)}</p>}<p><b>Total {inr(net)}</b><br />{b.payments.map((y) => <span key={y.id}>{dmy(y.date)}, {y.mode}: {inr(y.paise)}<br /></span>)}Paid {inr(b.paid)}{b.cancelled ? "" : `, due ${inr(b.due)}`}</p><footer>{me.settings.gstIncluded ? "Prices include GST where it applies." : "GST is not included."}</footer></div>;
  // Money goes back only by the owner's hand. Reception asks here, and the owner finds the question on the same bill.
  const asked = asks?.waiting.find((a) => a.kind === "refund" && a.invoice === b.id), sent = asks?.mine.find((a) => a.kind === "refund" && a.invoice === b.id);
  // An open request comes first, with the steps that answer it.
  const own = can("owner") && !b.cancelled && <div className="stack">{asked && <><ul><Request a={asked} bill /></ul><Empty>Returning the money or cancelling the bill answers it.</Empty></>}
        {b.paid > 0 && <Because main={asked !== undefined} ask="Return part of the money" go={`Return ${inr(paise(back) ?? 0)}`} off={!paise(back)} send={async (why) => { if (await app.do("bill.refund", { id, paise: paise(back), mode: out, why })) setBack(""); }}><Field label="Amount to return, in rupees" inputMode="decimal" value={back} set={setBack} /><Chips from={same(MODES)} value={out as "UPI"} set={setOut} label="How it goes back" /></Because>}
        <Because ask="Cancel this bill" go={`Cancel ${b.id}`} off={b.goods && shelf === null} send={(why) => app.do("bill.cancel", { id, why, mode: out, ...(shelf === null ? {} : { restock: shelf }) })}>
          {b.paid > 0 && <><p>{inr(b.paid)} goes back to the patient.</p><Chips from={same(MODES)} value={out as "UPI"} set={setOut} label="How it goes back" /></>}
          {b.goods && <><p>Did the goods come back?</p><Chips from={[["yes", "Back on the shelf"], ["no", "Not returned"]] as const} value={shelf === null ? null : shelf ? "yes" : "no"} set={(v) => setShelf(v === "yes")} label="Goods" /></>}</Because></div>;
  return (
    <>
      <h2>{b.name}</h2><p>{b.id}, {dmy(b.date)}, by {b.by}</p>{asked && own}
      {b.cancelled && <p className="warn">Cancelled: {b.reason}. The number stays.</p>}
      {!b.cancelled && <div className={`gauge ${b.due === 0 ? "full" : ""}`}><svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="96" className="base" /><motion.circle cx="110" cy="110" r="96" className="plan-pay" transform="rotate(-90 110 110)" initial={{ pathLength: 0 }} animate={{ pathLength: share }} /><motion.circle cx="110" cy="110" r="96" className="has" transform="rotate(-90 110 110)" initial={{ pathLength: 0 }} animate={{ pathLength: net ? b.paid / net : 1, opacity: b.paid > 0 || !net ? 1 : 0 }} />{b.due === 0 && <motion.path d="M74 112 100 138 148 84" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.3, duration: 0.3 }} />}</svg>
        {done && b.due === 0 && me.motion === "full" && Array.from({ length: 12 }, (_, k) => <motion.i key={k} className={`spark m${k % 4}`} initial={{ x: 0, y: 0, scale: 1 }} animate={{ x: Math.cos(k * 0.524) * 135, y: Math.sin(k * 0.524) * 135, scale: 0 }} transition={{ duration: 0.8, ease: "easeOut", delay: 0.15 }} />)}
        {b.due > 0 && <p><b>{inr(bad || p === null ? 0 : p)}</b><span>of {inr(b.due)} due</span></p>}</div>}
      {!b.cancelled && b.due === 0 && <p className="center" role="status">Fully paid.</p>}
      {b.due === 0 && <Back to={from} quiet={false} />}
      {!b.cancelled && b.due > 0 && <form className="form" onSubmit={(e) => { e.preventDefault(); if (!bad) void run(async () => { if (await app.do("bill.pay", { id, paise: p, mode })) { setDone(true); setText(null); } }); }}>
        <Field label="Amount in rupees" inputMode="decimal" value={amount} set={setText} />
        <input type="range" aria-label="Slide the amount" aria-valuetext={inr(p ?? 0)} min={0} max={b.due} step={10_000} value={Math.min(p ?? 0, b.due)} onChange={(e) => setText(rupees(Number(e.target.value) + 10_000 > b.due ? b.due : Number(e.target.value)))} />
        {bad && <p className="warn" role="alert">{bad}</p>}
        <Chips from={modes} value={mode} set={setMode} label="How it was paid" />
        <button className="btn" disabled={Boolean(bad) || busy}>Take {inr(bad || p === null ? 0 : p)}</button></form>}
      {b.due > 0 && <Back to={from} quiet />}
      <div className="rows">{b.lines.map((l) => <div className="row" key={l.id}><span><b>{l.label}{l.qty > 1 ? ` × ${l.qty}` : ""}</b><span>{l.discount ? `${inr(l.discount)} off. ` : ""}{l.gst === null ? "GST rate not set" : `GST ${l.gst / 100}%${l.tax ? `, ${inr(l.tax)} inside` : ""}`}</span></span><strong>{inr(l.net)}</strong></div>)}
        {b.credit > 0 && <div className="row"><span><b>Credit</b></span><strong>-{inr(b.credit)}</strong></div>}
        {b.payments.map((y) => <div className="row pay" key={y.id}><span><b>{y.paise < 0 ? "Returned" : "Paid"}, {y.mode}</b><span>{dmy(y.date)}, {clock(y.time)}, by {y.who}{y.reason ? `. ${y.reason}` : ""}</span></span><strong>{inr(y.paise)}</strong></div>)}</div>
      {b.unset && <p className="hush">No GST rate is set for this bill. Confirm rates and the bill format with your CA.</p>}
      <div className="two"><button className="btn ghost" onClick={() => printPage(paper, "A5")}><Icon n="print" size={20} />Print A5</button><button className="btn ghost" onClick={() => printPage(paper, "A4")}>Print A4</button></div>
      <div className="acts"><button className="link" onClick={() => app.open({ kind: "person", id: b.patient })}>Open patient</button><button className="link" onClick={() => app.open({ kind: "ask", patient: b.patient, invoice: b.id, about: `Bill ${b.id} of ${b.name}`, back: { kind: "bill", id: b.id } })}>Ask a colleague</button></div>
      {!can("owner") && !b.cancelled && <div className="stack">{sent && <p className="row pay" role="status"><span><b>{sent.title}</b><span>{stand(sent)}</span></span></p>}
        {(!sent || sent.status === "answered") && <Because key={sent?.id ?? 0} ask={b.paid > 0 ? "Ask the owner to return money" : "Ask the owner to cancel this bill"} go="Ask the owner" label={b.paid > 0 ? "Why, and how much" : "Why"} keep="Not now" send={(why) => app.do("ask.refund", { invoice: b.id, say: why })} />}</div>}
      {!asked && own}
    </>
  );
}
interface L { kind: "service" | "product"; ref: number; name: string; paise: number; qty: number; off: string }
/** A bill made at the desk: consultations, treatments and products together. */
export function Sell({ who: first, item }: { who?: number | undefined; item?: number | undefined }) {
  const app = useApp(), q = useGet("catalogue"), [who, setWho] = useState<number | null>(first ?? null), [lines, setLines] = useState<L[]>([]), [sure, setSure] = useState(false), [busy, run] = useSend(), c = q.data;
  const add = (l: Omit<L, "qty" | "off">) => { setSure(false); setLines((o) => (o.some((x) => x.kind === l.kind && x.ref === l.ref) ? o.map((x) => (x.kind === l.kind && x.ref === l.ref ? { ...x, qty: x.qty + 1 } : x)) : [...o, { ...l, qty: 1, off: "" }])); }, set = (n: number, over: Partial<L>) => setLines((o) => o.map((l, k) => (k === n ? { ...l, ...over } : l)).filter((l) => l.qty > 0));
  useEffect(() => { const i = c?.products.find((x) => x.id === item); if (i && !lines.length) add({ kind: "product", ref: i.id, name: i.name, paise: i.paise }); }, [c === undefined]);
  const goods = lines.filter((l) => l.kind === "product"), warn = useWarn(goods, who), asks = useGet(warn.some((w) => w.ask) ? "asks" : null).data;
  if (!c) return <Wait q={q}>{null}</Wait>;
  const off = (l: L) => (l.off.trim() ? paise(l.off) ?? -1 : 0), total = lines.reduce((t, l) => t + l.qty * l.paise - Math.max(0, off(l)), 0), bad = lines.some((l) => off(l) < 0 || off(l) > l.qty * l.paise) ? "Check the discount." : lines.some((l) => off(l) * 100 > l.qty * l.paise * c.limit) ? `Your login can give at most ${c.limit}% off.` : "", stop = warn.some((w) => w.stop), check = warn.some((w) => !w.by);
  return (
    <>
      <h2>New bill</h2><Who id={who} set={(id) => setWho(id)} fresh={(name) => app.open({ kind: "new", name })} />
      <div className="rows">{lines.map((l, n) => <div className="row edit" key={l.kind + l.ref}><span><b>{l.name}</b><span>{inr(l.paise)} each</span></span><div className="qty small"><button aria-label={`One less ${l.name}`} onClick={() => set(n, { qty: l.qty - 1 })}>−</button><output>{l.qty}</output><button aria-label={`One more ${l.name}`} onClick={() => set(n, { qty: l.qty + 1 })}>+</button></div><input aria-label={`Discount on ${l.name}, in rupees`} placeholder="Off ₹" inputMode="decimal" value={l.off} onChange={(e) => set(n, { off: e.target.value })} /></div>)}</div>
      {lines.length > 0 && <p className="total">Total <b>{inr(total)}</b></p>}
      {bad && <p className="warn" role="alert">{bad}</p>}{warn.map((w) => {
        if (w.by) return <p className="row pay" role="status" key={w.item}><span><b>{w.by} allowed this today</b><span>{w.name}, once, for this patient.</span></span></p>;
        const sent = w.ask ? asks?.mine.find((a) => a.kind === "sale" && a.item === w.item && a.patient === who && !(a.status === "answered" && a.yes)) : undefined;
        return <div className="warn" key={w.item}><p role="alert">{w.say}</p>{sent && <p role="status">{sent.status === "open" ? "The doctors have your question. The answer shows here." : stand(sent)}</p>}{w.ask && asks && !(sent && sent.status !== "answered") && <button className="btn" disabled={busy} onClick={() => run(() => app.do("ask.sale", { patient: who, item: w.item, qty: goods.find((l) => l.ref === w.item)?.qty ?? 1 }))}>{sent ? "Ask again" : "Ask a doctor"}</button>}</div>;
      })}
      {check && !stop && <label className="tick"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>I have checked this with the patient</span></label>}
      <button className={`btn ${stop ? "ghost" : ""}`} disabled={who === null || !lines.length || Boolean(bad) || stop || (check && !sure) || busy} onClick={() => run(async () => { const r = await app.do("bill.make", { patient: who, checked: sure, lines: lines.map((l) => ({ kind: l.kind, ref: l.ref, qty: l.qty, discount: off(l) })) }); if (r) app.open({ kind: "bill", id: r.id }); })}>Make the bill</button>
      <h3>Treatments</h3><div className="chips">{c.services.map((s) => <button key={s.id} onClick={() => add({ kind: "service", ref: s.id, name: s.name, paise: s.paise })}>{s.name}</button>)}</div>
      <h3>Products</h3><div className="chips">{c.products.map((s) => <button key={s.id} disabled={s.usable === 0} onClick={() => add({ kind: "product", ref: s.id, name: s.name, paise: s.paise })}>{s.name}</button>)}</div>
      {who !== null && <Open to={{ kind: "advance", patient: who }}>Take an advance instead</Open>}
    </>
  );
}
interface Warning { item: number; name: string; say: string; stop: boolean; ask: boolean; by?: string }
/** What the seller must know about each product for this patient. An allergy is a question for a doctor, a missing prescription is not. `by` is the doctor who allowed it today. */
function useWarn(goods: L[], who: number | null): Warning[] {
  const id = (n: number) => goods[n]?.ref, on = (n: number) => (goods[n] && who ? "buyers" as const : null), a = useGet(on(0), { id: id(0) }).data, b = useGet(on(1), { id: id(1) }).data, c = useGet(on(2), { id: id(2) }).data, d = useGet(on(3), { id: id(3) }).data;
  return [a, b, c, d].flatMap((l, n): Warning[] => {
    const g = goods[n];
    if (!l || !g || who === null) return [];
    const p = l.find((x) => x.id === who), w = p?.warn, base = { item: g.ref, name: g.name };
    if (!p) return [{ ...base, say: `${g.name} is a medicine, and this person has no current prescription for it.`, stop: true, ask: false }];
    return w ? [{ ...base, say: w.say, stop: w.stop, ask: w.stop, ...(w.allowed ? { by: w.allowed.by } : {}) }] : [];
  });
}
export function Advance({ patient }: { patient: number }) {
  const app = useApp(), p = useGet("patient", { id: patient }).data, [text, setText] = useState(""), [mode, setMode] = useState("UPI"), [busy, run] = useSend(), amount = paise(text);
  return <><Form title={`Advance from ${p?.name ?? "…"}`} busy={busy} go={`Take ${inr(amount ?? 0)}`} off={!amount} send={() => run(async () => { if (await app.do("advance.take", { patient, paise: amount, mode })) app.open({ kind: "person", id: patient }); })}>
    {p && p.advance > 0 && <p className="hush">{inr(p.advance)} is kept already.</p>}<Field label="Amount in rupees" inputMode="decimal" value={text} set={setText} /><Chips from={same(MODES)} value={mode as "UPI"} set={setMode} label="How it was paid" /></Form>
    {p && p.advance > 0 && app.can("owner") && <Because ask={`Return ${inr(p.advance)}`} go="Return it" send={(why) => app.do("advance.return", { patient, paise: p.advance, mode, why })} />}</>;
}
export function PackSell({ who: first }: { who?: number | undefined }) {
  const app = useApp(), q = useGet("catalogue"), [who, setWho] = useState<number | null>(first ?? null), [plan, setPlan] = useState<number | null>(null), [busy, run] = useSend(), c = q.data, now = useNow().date;
  if (!c) return <Wait q={q}>{null}</Wait>;
  return <><h2>Sell a package</h2><Who id={who} set={(id) => setWho(id)} />
    <div className="rows">{c.plans.map((p) => <button key={p.id} className={`row ${plan === p.id ? "on" : ""}`} aria-pressed={plan === p.id} onClick={() => setPlan(p.id)}><span><b>{p.name}</b><span>{inr(Math.round(p.paise / p.sessions))} a session, use before {dmy(addDays(now, p.days))}</span></span><strong>{inr(p.paise)}</strong></button>)}{c.plans.length === 0 && <Empty>No packages yet. The owner adds them in Settings.</Empty>}</div>
    <button className="btn" disabled={who === null || plan === null || busy} onClick={() => run(async () => { const r = await app.do("pack.sell", { patient: who, plan }); if (r) app.open({ kind: "bill", id: r.id }); })}>Sell and take payment</button></>;
}
/** The owner's steps for a package: more time, or pay back what is left. */
export function PackPanel({ id, patient }: { id: number; patient: number }) {
  const app = useApp(), p = useGet("patient", { id: patient }).data, k = p?.packs.find((x) => x.id === id), [to, setTo] = useState(""), [mode, setMode] = useState("UPI");
  if (!k) return <Empty>One moment…</Empty>;
  return <><h2>{p?.name}</h2><Ring k={k} />
    {!k.closed && app.can("owner") && <><Because ask="Give more time" go="Extend" off={to <= k.expiry} send={(why) => app.do("pack.extend", { id, to, why })}><Field label="New last day" type="date" value={to} set={setTo} /></Because>
      {k.used < k.total && <Because ask="Close it and pay back the rest" go="Close and pay back" send={(why) => app.do("pack.refund", { id, why, mode })}><p>{plural(k.used, "session")} used. The app keeps their share of the price and returns the rest of what was paid.</p><Chips from={same(MODES)} value={mode as "UPI"} set={setMode} label="How it goes back" /></Because>}</>}
    <Open to={{ kind: "person", id: patient }}>Open patient</Open></>;
}
export function Join({ who: first }: { who?: number | undefined }) {
  const app = useApp(), q = useGet("catalogue"), [who, setWho] = useState<number | null>(first ?? null), [plan, setPlan] = useState<number | null>(null), [busy, run] = useSend(), c = q.data;
  if (!c) return <Wait q={q}>{null}</Wait>;
  return <><h2>New member</h2><Who id={who} set={(id) => setWho(id)} /><div className="rows">{c.members.map((m) => <button key={m.id} className={`row ${plan === m.id ? "on" : ""}`} aria-pressed={plan === m.id} onClick={() => setPlan(m.id)}><span><b>{m.name}</b><span>{[...m.includes.map((x) => `${x.qty} × ${c.services.find((s) => s.id === x.service)?.name} each month`), m.discount ? `${m.discount}% off other treatments` : ""].filter(Boolean).join(", ")}</span></span><strong>{inr(m.paise)}</strong></button>)}</div>
    <button className="btn" disabled={who === null || plan === null || busy} onClick={() => run(async () => { const r = await app.do("member.join", { patient: who, plan }); if (r) app.open({ kind: "bill", id: r.id }); })}>Join and take payment</button></>;
}
