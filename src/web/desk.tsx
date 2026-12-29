import { type ReactNode, useRef, useState } from "react";
import type { Card } from "../core/diary";
import { STATUS } from "../core/words";
import { addDays, clock, daysFrom, dmy, inr, plural } from "../core/kit";
import { useApp, useGet, useNow, useSend } from "./client";
import { Area, Because, Chips, Days, Empty, Field, first, Form, More, Open, Tick, Wait, whole } from "./bits";
import { stand } from "./asks";
import { Colleague } from "./care";
import { Book, Booked, Move } from "./diary";
import { useDraft } from "./draft";
import { Icon } from "./icons";
import { printPage } from "./print";
import { atDesk, clearsItself, deskSteps, firstIn, hour, inPart, offered, passed, planPanel, planSay, printed, span, unfinishedFor, unwanted, waitsFor, wished, wishOf } from "./steps";

// Reception's own steps: the desk after a visit, a website request, a late patient, the evening list and calls.

/** Calls the number with one tap on a phone, and shows it for a phone that stands beside the screen. */
export function Tel({ mobile, children, kind = "btn ghost", label }: { mobile: string; children: ReactNode; kind?: string; label?: string }) { return mobile ? <a className={kind} href={`tel:${mobile.replace(/\s/g, "")}`} aria-label={label}>{children}</a> : null; }

/** Call an enquiry, or say that nobody answered. After several times it asks whether to give up. */
export function Reach({ l, asking }: { l: { id: number; mobile: string; tries: number }; asking?: (yes: boolean) => void }) {
  const app = useApp(), [close, setClose] = useState(false), [busy, run] = useSend();
  if (close) return <div className="warn" role="alert"><p>Nobody answered {plural(l.tries, "time")}. Close this request?</p><div className="two"><button type="button" className="btn small" disabled={busy} onClick={() => run(async () => { if (await app.do("lead.status", { id: l.id, status: "lost" })) app.close(); })}>Close this request</button><button type="button" className="btn small ghost" onClick={() => app.close()}>Keep it</button></div></div>;
  return <div className="two"><Tel mobile={l.mobile}><Icon n="calls" size={20} />Call them</Tel><button type="button" className="btn ghost" disabled={busy} onClick={() => run(async () => { const r = await app.do("lead.noanswer", { id: l.id }); if (r?.ask) { setClose(true); asking?.(true); } else if (r) app.close(); })}>No answer</button></div>;
}

/** Prints the finished prescription, and the record says so. It has no diagnosis, no notes and no allergies, because the server leaves them out. */
function PrintRx({ id, kind, size = "A5", children, done }: { id: number; kind: string; size?: "A4" | "A5"; children: ReactNode; done?: () => void }) {
  const app = useApp(), x = useGet("desk.rx", { id }).data;
  const paper = x && <div className="rxprint"><header><h1>{x.clinic.name}</h1><p>{[x.clinic.address, x.clinic.phone].filter(Boolean).join(", ")}</p></header><p><b>{x.signed}</b></p><hr /><p><b>{x.name}</b>, {x.no}{x.age !== null ? `, ${x.age} years` : ""}, {x.gender === "F" ? "female" : x.gender === "M" ? "male" : "other"}<br />Date: {dmy(x.date)}</p><ol>{x.lines.map((l, i) => <li key={i}><b>{l.name}{l.potency && !l.name.includes(l.potency) ? ` ${l.potency}` : ""}</b>{l.form && ` (${l.form.toLowerCase()})`}<br />{[l.dose, l.often, l.days].filter(Boolean).join(", ")}</li>)}</ol>{x.advice && <p><b>Advice</b><br />{x.advice}</p>}{x.follow && <p>Next visit: {dmy(x.follow)}</p>}<p className="sign">Signature</p><footer>Prescription {x.id}{x.version > 1 ? `, version ${x.version}` : ""}</footer></div>;
  return <button type="button" className={kind} disabled={!paper} onClick={() => { if (!paper) return; printPage(paper, size); printed.add(id); void app.do("desk.printed", { id }); done?.(); }}>{children}</button>;
}

type Warn = { say: string; stop: boolean } | null;
/** What the seller must know about each product, for the first six. The server checks all of them again. */
function useWarnings(items: number[], who: number): Map<number, Warn> {
  const got = [0, 1, 2, 3, 4, 5].map((k) => useGet(items[k] ? "buyers" : null, { id: items[k] }).data), m = new Map<number, Warn>();
  got.forEach((l, k) => { const id = items[k]; if (!id || !l) return; const p = l.find((x) => x.id === who); m.set(id, p ? p.warn : { say: "This is a medicine, and there is no current prescription for it.", stop: true }); });
  return m;
}
/** The products of the prescription. Reception ticks what the patient wants, and one bill has them all. */
function Products({ who, appt, sell, main }: { who: number; appt: number; sell: { item: number; name: string; paise: number }[]; main: boolean }) {
  const app = useApp(), [on, setOn] = useState<number[]>([]), [sure, setSure] = useState(false), [busy, run] = useSend(), warn = useWarnings(sell.map((s) => s.item), who), w = (id: number) => warn.get(id) ?? null, asked = useGet("asks").data?.mine.filter((a) => a.kind === "sale" && a.patient === who) ?? [], want = sell.filter((s) => on.includes(s.item) && !w(s.item)?.stop), check = want.some((s) => w(s.item));
  // The question to the doctor and the answer stand here. A yes that is used up can be asked again.
  const told = (item: number) => { const a = asked.find((x) => x.item === item); return a && !(a.status === "answered" && a.yes) ? <p role="status"><b>{stand(a)}</b></p> : null; };
  const leave = (rest: { item: number }[]) => { for (const s of rest) unwanted.add(`${appt}-${s.item}`); app.refresh(); };
  return <div className="goods">{sell.map((s) => <div key={s.item}>{w(s.item)?.stop
      ? <div className="warn"><span><b>{s.name}</b><br />{w(s.item)?.say}</span>{told(s.item) ?? <Open to={{ kind: "ask", what: "sale", patient: who, item: s.item, about: s.name, back: { kind: "desk", appt } }}>Ask the doctor</Open>}</div>
      : <Tick on={on.includes(s.item)} set={(v) => { setSure(false); setOn((o) => (v ? [...o, s.item] : o.filter((x) => x !== s.item))); }}><b>{s.name}</b>, {inr(s.paise)}</Tick>}</div>)}
    {want.map((s) => w(s.item)).filter((x) => x !== null).map((x) => <p className="warn" role="alert" key={x.say}>{x.say}</p>)}
    {check && <Tick on={sure} set={setSure}>I have checked this with the patient</Tick>}
    <div className="two"><button className={`btn small ${main && want.length ? "" : "ghost"}`} disabled={!want.length || (check && !sure) || busy} onClick={() => run(async () => { if (await app.do("bill.make", { patient: who, checked: sure, lines: want.map((s) => ({ kind: "product", ref: s.item, qty: 1, discount: 0 })) })) leave(sell.filter((s) => !want.includes(s))); })}>{want.length ? `Make the bill, ${inr(want.reduce((t, s) => t + s.paise, 0))}` : "Make the bill"}</button><button className="btn small ghost" onClick={() => leave(sell)}>Wants none</button></div></div>;
}
/** After the visit: print, sell, take the money, book the next visit, and say goodbye. */
export function Desk({ appt }: { appt: number }) {
  const app = useApp(), now = useNow().date, q = useGet("desk", { appt }), d = q.data, v = useGet("visit", { id: appt }).data, p = useGet(v ? "patient" : null, { id: v?.patient }).data, soon = useGet(v ? "links" : null, { patient: v?.patient }).data?.visits.find((x) => x.date > now), day = useGet("day", { date: now }).data?.visits ?? [], [ask, setAsk] = useState(false), [busy, run] = useSend();
  if (!d || !v || !p) return <Wait q={q}><Empty>One moment…</Empty></Wait>;
  const name = first(v.name), sell = d.sell.filter((s) => !unwanted.has(`${appt}-${s.item}`)), bills = p.bills.filter((b) => !b.cancelled && (b.date === now || b.date === v.date)), due = bills.filter((b) => b.due > 0), before = p.due - due.reduce((t, b) => t + b.due, 0), old = p.bills.filter((b) => !b.cancelled && b.due > 0 && !due.includes(b)).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  // A treatment of today that follows the first visit: nobody goes home yet. At the end one tap sends this person home from all of today's visits.
  const waits = waitsFor(day, { id: appt, patient: v.patient }), too = day.filter((x) => x.patient === v.patient && x.id !== appt && atDesk(x) && !x.plan);
  const steps = deskSteps({ rx: d.rx.length, unprinted: d.rx.filter((x) => !printed.has(x.id)).length, sell: sell.length, bills: bills.length, due: due.length, plan: d.plan !== null }), next = steps.find((s) => !s.done)?.key, kind = (k: string, n = 0) => `btn small ${k === next && n === 0 ? "" : "ghost"}`;
  const later = d.plan ? undefined : soon;
  if (v.away) return <><h2>{v.name}</h2><p>{name} has gone home.</p><button className="btn ghost" onClick={() => app.open({ kind: "visit", id: appt })}>Open the visit</button></>;
  const line = (key: string, done: boolean, title: ReactNode, sub: ReactNode, act: ReactNode, below?: ReactNode) => <li key={key} className={done ? "done" : ""}><i>{done ? <Icon n="check" size={20} /> : null}</i><span className="say"><b>{title}</b>{sub && <span>{sub}</span>}</span>{act}{below}</li>;
  return (
    <>
      <h2>{v.name}</h2><p>{d.refused ? `Did not agree to ${v.what}. ${v.short} has written down why. There is no bill for it.` : `${v.what} with ${v.short} is done.`}{d.tenant && ` ${v.short} takes the fee.`}</p>
      {(steps.length > 0 || later) && <ol className="steps">
        {steps.map((s) => s.key === "print" ? d.rx.map((x, n) => { const did = printed.has(x.id); return line(`x${x.id}`, did, `Print the prescription${x.version > 1 ? `, version ${x.version}` : ""}`, x.doctor, <PrintRx id={x.id} kind={did ? "btn small ghost" : kind("print", d.rx.findIndex((y) => !printed.has(y.id)) - n)} done={app.refresh}>{did ? "Again" : "Print"}</PrintRx>); })
          : s.key === "sell" ? line("sell", false, "Products from the prescription", "Tick what the patient wants", null, <Products who={v.patient} appt={appt} sell={sell} main={next === "sell"} />)
          : s.key === "pay" ? (s.done ? line("pay", true, "Paid", bills.map((b) => b.id).join(", "), null) : due.map((b, n) => line(b.id, false, `Take ${inr(b.due)}`, `${b.id}, ${b.what}`, <button className={kind("pay", n)} aria-label={`Take the payment for ${b.id}`} onClick={() => app.open({ kind: "bill", id: b.id, back: { kind: "desk", appt } })}>Take</button>)))
          : d.plan && line("book", false, "Book the next visit", planSay(d.plan), <button className={kind("book")} aria-label={`${d.plan.today ? "Walk-in now" : "Book"}, ${d.plan.what}`} onClick={() => d.plan && app.open(planPanel(v.patient, d.plan, now, { kind: "desk", appt }))}>{d.plan.today ? "Walk-in now" : "Book"}</button>,
            ask ? <div className="warn"><p>Take this off the list? Nobody will remind {name}. If you leave it, you get a call to make on a later day.</p><div className="two"><button className="btn small" disabled={busy} onClick={() => run(async () => { if (await app.do("plan.drop", { id: d.plan?.id })) setAsk(false); })}>Take it off</button><button className="btn small ghost" onClick={() => setAsk(false)}>Leave it</button></div></div> : <button className="link" onClick={() => setAsk(true)}>Not now</button>))}
        {later && line("later", true, "Next visit is booked", `${later.what}, ${dmy(later.date)}, ${clock(later.start)}`, null)}</ol>}
      {before > 0 && <div className="row"><span><b>{inr(before)}</b><span>is still open from before today</span></span>{old && <button className="btn small ghost" aria-label={`Take the payment for ${old.id}, ${dmy(old.date)}`} onClick={() => app.open({ kind: "bill", id: old.id, back: { kind: "desk", appt } })}>Take</button>}</div>}
      {waits ? <><p className="known"><Icon n="check" size={20} />{name} {waits.status === "inroom" ? "is in the room" : "waits"} for {waits.what} now</p><button className={next ? "btn ghost" : "btn"} onClick={() => app.close()}>Done for now</button></>
        : <button className={next ? "btn ghost" : "btn"} disabled={busy} onClick={() => run(async () => { for (const x of too) if (!await app.do("visit.away", { id: x.id })) return; if (await app.do("visit.away", { id: appt })) app.close(); })}>{name} can go home</button>}
      <More say="Something else"><Open to={{ kind: "ask", what: "help", appt, patient: v.patient, about: v.name, back: { kind: "desk", appt } }}>Ask for help</Open><Open to={{ kind: "visit", id: appt }}>Open the visit</Open>{d.rx.map((x) => <PrintRx key={x.id} id={x.id} kind="btn ghost" size="A4" done={app.refresh}>Print the prescription on A4</PrintRx>)}</More>
    </>
  );
}

/** A website request, or any enquiry that said yes, becomes a booked visit in one step. */
export function Confirm({ lead }: { lead: number }) {
  const q = useGet("leads"), l = q.data?.list.find((x) => x.id === lead);
  if (!l) return <Wait q={q}><Empty>That request was not found.</Empty></Wait>;
  if (l.status === "converted") return <><h2>{l.name}</h2><p>This request is booked already.</p>{l.patient && <Open to={{ kind: "person", id: l.patient }}>Open patient</Open>}</>;
  return <ConfirmForm key={l.id} l={l} />;
}
type Lead = NonNullable<ReturnType<typeof useGet<"leads">>["data"]>["list"][number];
function ConfirmForm({ l }: { l: Lead }) {
  // Words like "Hydrafacial" name the treatment just as well as a choice on the website.
  const app = useApp(), { me } = app, asked = l.service ?? me.services.find((s) => s.active && s.name.toLowerCase() === l.interest.trim().toLowerCase())?.id ?? null, now = useNow(), ahead = useGet("home").data?.next ?? addDays(now.date, 1), [f, setF] = useState({ age: "", dob: "", gender: "", guardian: "" }), [notice, setNotice] = useState(false), [agreed, setAgreed] = useState(false), [asking, setAsking] = useState(false), [busy, run] = useSend();
  const [service, setService] = useState<number | null>(asked), [doctor, setDoctor] = useState<number | null>(null), [day, setDay] = useState<string | null>(null), [at, setAt] = useState<number | null>(null), [change, setChange] = useState(asked === null);
  const wish = l.day && l.day >= now.date ? l.day : ahead, date = day ?? wish, docs = me.doctors.filter((d) => !l.known || !d.tenant), treats = me.services.filter((s) => s.active && docs.some((d) => d.does.includes(s.id))), slots = useGet(service === null ? null : "slots", { date, service, patient: l.known?.id ?? null });
  // The clinic's own doctors come first. The day and the part of the day are what the person asked for, until someone chooses another time.
  const mine = (id: number) => me.doctors.find((d) => d.id === id)?.tenant ?? false, free = [...(slots.data ?? [])].sort((a, b) => Number(mine(a.id)) - Number(mine(b.id))), one = free.find((d) => d.id === doctor) ?? free.find((d) => firstIn(d.times, l.part) !== null) ?? free.find((d) => d.times.length) ?? free[0], times = one?.times ?? [], start = at !== null && times.includes(at) ? at : firstIn(times, l.part), fits = inPart(times, l.part), few = !change && fits.length > 0;
  const age = f.dob ? Math.floor(daysFrom(f.dob, now.date) / 365.25) : whole(f.age), minor = age !== null && age < 18, set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v })), what = me.services.find((s) => s.id === service)?.name;
  const lost = () => run(async () => { if (await app.do("lead.status", { id: l.id, status: "lost" })) app.close(); });
  return (
    <>
      <h2>{l.name}</h2><p>{l.service ? `${l.interest}. ${wishOf(l)}` : l.interest}<br />{l.mobile}{l.tries > 0 && <><br />Called {l.tries === 1 ? "once" : `${l.tries} times`}, no answer</>}</p>
      <Reach l={l} asking={setAsking} />
      {!asking && <><Form busy={busy} go={start === null ? "Choose a time" : `Book ${clock(start)} and confirm`} off={service === null || !one || start === null} send={() => run(async () => { const r = await app.do("lead.confirm", { id: l.id, service, doctor: one?.id, date, start, gender: f.gender, dob: f.dob, age: f.dob ? null : whole(f.age), guardian: f.guardian, agreed, notice }); if (r) app.open({ kind: "link", patient: r.send.patient, name: l.name, mobile: l.mobile, visit: r.send.appt }); })}>
        {change ? <><h3>Treatment</h3><Chips from={treats.map((s) => [s.id, s.name] as const)} value={service} set={(v) => { setService(v); setAt(null); }} label="Treatment" />{free.length > 0 && <><h3>Doctor</h3><Chips from={free.map((d) => [d.id, d.short] as const)} value={one?.id ?? null} set={setDoctor} label="Doctor" /></>}<h3>Day</h3><Days value={date} set={setDay} ahead={8} /></>
          : <button type="button" className="row" onClick={() => setChange(true)}><span><b>{what}{one && ` with ${one.short}`}</b><span>{wishOf({ day: date, part: "" })}</span></span><strong className="link">Change</strong></button>}
        {service !== null && <Wait q={slots}><div className="chips" role="group" aria-label="Time">{offered(few ? fits : times).map((t) => <button type="button" key={t} aria-pressed={start === t} onClick={() => setAt(t)}>{clock(t)}</button>)}</div>
          {times.length === 0 ? <Empty>Nothing is free that day{one ? ` with ${one.short}` : ""}. Choose another day.</Empty> : l.part && !fits.length && <Empty>Nothing is free in the {l.part.toLowerCase()} that day. Choose another time or day.</Empty>}</Wait>}
        {one && mine(one.id) && <p className="hush">{l.name} becomes a patient of {one.short}, not of the clinic.</p>}
        {l.known ? <p className="known"><Icon n="check" size={20} />Already a patient</p> : <>
          <div className="pair"><Field label="Age in years" inputMode="numeric" value={f.age} set={(x) => setF((o) => ({ ...o, age: x, dob: "" }))} /><Field label="or date of birth" type="date" value={f.dob} set={(x) => setF((o) => ({ ...o, dob: x, age: "" }))} /></div>
          <Chips from={[["F", "Female"], ["M", "Male"], ["X", "Other"]] as const} value={f.gender} set={set("gender")} label="Gender" />
          {minor && <><Field label="Guardian's name" value={f.guardian} set={set("guardian")} /><Tick on={agreed} set={setAgreed}>The guardian agrees</Tick></>}
          <Tick on={notice} set={setNotice}>Privacy notice given</Tick></>}
      </Form>
      <More say="Something else"><Open to={{ kind: "message", lead: l.id, name: l.name, mobile: l.mobile }}>Message on WhatsApp</Open><Open to={{ kind: "lead", id: l.id }}>Change the enquiry</Open><button className="btn ghost" disabled={busy} onClick={lost}>Close this request</button></More></>}
    </>
  );
}

/** Someone who has not come yet: call, write down what they said, or offer another time. */
export function Late({ appt }: { appt: number }) {
  const app = useApp(), now = useNow(), q = useGet("visit", { id: appt }), a = q.data, [move, setMove] = useState(false), { v: own, set: setOwn, clear } = useDraft(`late-${appt}`, ""), [busy, run] = useSend();
  if (!a) return <Wait q={q}>{null}</Wait>;
  if (move) return <><h2>Move {a.name}</h2><p>{a.what}, booked for {clock(a.start)}</p><Move id={appt} back={() => setMove(false)} /></>;
  if (a.status !== "booked" && a.status !== "confirmed") return <><h2>{a.name}</h2><p>{STATUS[a.status]}</p><Open to={{ kind: "visit", id: appt }}>Open the visit</Open></>;
  // What they said on the phone counts until ten minutes after the time they gave.
  const late = now.min - a.start, coming = passed(a, now.min) ? "" : a.coming, offer = late >= app.me.settings.lateMove && !coming, say = (word: string) => run(async () => { if (await app.do("visit.coming", { id: appt, say: word })) { clear(); app.close(); } });
  return (
    <>
      <h2>{a.name}</h2><p>{a.what} with {a.short} at {clock(a.start)}<br /><b className="due">{coming || (late > 0 ? `${span(late)} late` : "Expected")}</b>{a.coming && !coming && <><br />They said: {a.coming}</>}</p>
      <div className="stack">{offer && <button className="btn" onClick={() => setMove(true)}>Offer a new time</button>}<Tel mobile={a.mobile} kind={offer ? "btn ghost" : "btn"}><Icon n="calls" size={20} />Call {a.mobile}</Tel></div>
      <h3>Coming in</h3><div className="chips" role="group" aria-label="When they come">{[10, 20, 30].map((n) => <button key={n} disabled={busy} onClick={() => say(`Here about ${hour(now.min + n)}`)}>{n} minutes</button>)}</div>
      <div className="two"><button className="btn ghost" disabled={busy} onClick={() => run(async () => { if (await app.do("visit.arrive", { id: appt })) app.close(); })}>Check in</button>{!offer && <button className="btn ghost" onClick={() => setMove(true)}>Move the visit</button>}</div>
      <More say="Did not come, or something else">{late >= 0 && <button className="btn ghost" disabled={busy} onClick={() => run(async () => { if (await app.do("visit.close", { id: appt, as: "noshow" })) app.close(); })}>Did not come</button>}
        <form className="form" onSubmit={(e) => { e.preventDefault(); if (own.trim()) void say(own.trim()); }}><Field label="What they said" value={own} set={setOwn} placeholder="For example Stuck in traffic" /><button className="btn ghost" disabled={busy || !own.trim()}>Save</button></form><Open to={{ kind: "visit", id: appt }}>Open the visit</Open></More>
      <Colleague appt={appt} patient={a.patient} about={`${a.name}, ${a.what}`} back={{ kind: "late", appt }} />
    </>
  );
}

/** Visits that nobody finished. The list stays until it is empty. */
export function Unfinished() {
  const app = useApp(), q = useGet("unfinished"), list = unfinishedFor(q.data ?? [], app.can("desk") || !app.can("session"), app.can("desk"));
  return <><h2>Not finished</h2><Wait q={q}>{list.length ? <p>Say how each visit ended.</p> : <Empty>Every visit is finished.</Empty>}<div className="rows">{list.map((a) => <Left key={a.id} a={a} />)}</div></Wait></>;
}
function Left({ a }: { a: Card }) {
  const app = useApp(), past = a.date < useNow().date, [busy, run] = useSend(), inside = a.status === "inroom", here = a.status === "arrived", done = a.status === "done", ask = (say: string) => <button className="btn small ghost" onClick={() => app.open({ kind: "ask", what: "help", to: a.doctor, appt: a.id, patient: a.patient, about: a.name, back: { kind: "unfinished" } })}>{say}</button>;
  return <div className="row tall"><span><b>{a.name}</b><span>{a.what}, {dmy(a.date)}, {clock(a.start)}</span><span>{inside ? `Still in the ${a.roomName.toLowerCase()}` : here ? "Checked in, but the visit was never started" : done ? "Done, but nobody sent them home" : "Never checked in"}</span>{here && <span>{past ? (a.mine ? "It cannot be started or finished after that day. Cancel it." : `It cannot be finished after that day. Ask ${a.short} what happened, or cancel it.`) : a.mine ? "Start it, or cancel it." : `${a.short} can still start and finish it today.`}</span>}</span>
    <div className="acts reach">{inside ? (a.next?.ask === "finish" ? <button className="btn small" aria-label={`Finish: ${a.name}`} onClick={() => app.open({ kind: "finish", id: a.id })}>Finish</button> : ask(`Ask ${a.short} to finish`))
      : done ? <button className="btn small" aria-label={`At the desk: ${a.name}`} onClick={() => app.open({ kind: "desk", appt: a.id })}>At the desk</button> : <>{here && !a.mine && ask(`Ask ${a.short}`)}{!here && <button className="btn small ghost" aria-label={`Did not come: ${a.name}`} disabled={busy} onClick={() => run(() => app.do("visit.close", { id: a.id, as: "noshow" }))}>Did not come</button>}<Because ask="Cancel" of={a.name} go="Cancel the visit" send={(why) => app.do("visit.close", { id: a.id, as: "cancelled", why })} /></>}</div></div>;
}

/** How a call ended. What the call is about stands on top, so the person who calls has it ready. */
export function Outcome({ call }: { call: number }) {
  const app = useApp(), now = useNow().date, q = useGet("calls"), kept = useRef<Call | undefined>(undefined), f = q.data?.find((x) => x.id === call) ?? kept.current, was = useGet(f?.appt ? "visit" : null, { id: f?.appt }), old = was.data, [booking, setBooking] = useState(false), [bad, setBad] = useState(false), [note, setNote] = useState(""), [moved, setMoved] = useState<Parameters<typeof Booked>[0] | null>(null), [busy, run] = useSend();
  kept.current = f;
  if (moved) return <Booked {...moved} />;
  // This call goes off the list only once something is booked.
  if (booking && f) return <Book from={{ kind: "book", who: f.patient, ...(old ? { service: old.service } : {}) }} booked={() => app.do("call.done", { id: f.id, result: "book", note })} />;
  if (!f) return <Wait q={q}><Empty>This call is done.</Empty></Wait>;
  if (f.appt && !old && !was.error) return <Empty>One moment…</Empty>;
  const name = first(f.name), end = (result: string) => run(async () => { if (await app.do("call.done", { id: f.id, result, note })) app.close(); }), wish = wished(f.why), move = f.kind === "move" && f.appt !== null && f.appt === old?.id && ["booked", "confirmed", "arrived"].includes(old.status);
  // A booking that takes the call off the list by itself needs no mark first.
  const book = () => { if (clearsItself(f)) app.open(f.plan ? planPanel(f.patient, f.plan, now) : { kind: "book", who: f.patient, ...(old ? { service: old.service, doctor: old.doctor } : {}) }); else setBooking(true); };
  return (
    <>
      <h2>{f.name}</h2><p>{f.why}{f.plan && <><br />{planSay(f.plan)}</>}</p>
      <div className="two"><Tel mobile={f.mobile}><Icon n="calls" size={20} />{f.mobile}</Tel>{f.bill ? <Open to={{ kind: "bill", id: f.bill }}>Open the bill</Open> : f.rx && app.can("desk") ? <PrintRx id={f.rx} kind="btn ghost">Print the new one</PrintRx> : f.rx && app.can("rx") ? <Open to={{ kind: "rxview", id: f.rx }}>Open the new one</Open> : f.kind === "locked" && f.ref.split("-")[1] === "rx" && !app.can("rx") ? <Open quiet={false} to={{ kind: "ask", what: "help", to: "doctor", patient: f.patient, about: `New prescription link for ${f.name}`, say: "Please send a new private link for the prescription. The old one is locked.", back: { kind: "outcome", call: f.id } }}>Ask the doctor for a new link</Open> : f.kind === "locked" ? <Open quiet={false} to={{ kind: "link", patient: f.patient, name: f.name, mobile: f.mobile }}>Make a new link</Open> : f.kind === "member" ? <button className="btn ghost" onClick={() => app.go("more/members")}>Open members</button> : <Open to={{ kind: "person", id: f.patient }}>Open patient</Open>}</div>
      {bad ? <><Area label="What is the problem?" rows={3} value={note} set={setNote} hint="The doctor reads this on Today." /><button className="btn" disabled={busy || note.trim().length < 3} onClick={() => end("problem")}>Tell the doctor</button><button className="btn ghost" onClick={() => { setBad(false); setNote(""); }}>Back</button></> : <>
        {move && f.appt ? <><h3>A new time for {name}</h3><Move id={f.appt} day={wish.day} part={wish.part} done={setMoved} /></> : null}
        <h3>How did the call go?</h3>
        <div className="stack">{!move && f.todo === "book" ? <button className="btn" disabled={busy} onClick={book}>Wants to book</button> : null}
          <button className={move || f.todo === "book" || f.kind === "locked" ? "btn ghost" : "btn"} disabled={busy} onClick={() => end("fine")}>{move ? "Keeps the old time" : f.todo === "book" ? "Does not want to book" : f.bill ? "Will pay" : "Fine"}</button>
          {!move && f.todo !== "book" && !f.bill && <button className="btn ghost" disabled={busy} onClick={book}>Wants to book</button>}
          <div className="two"><button className="btn ghost" onClick={() => setBad(true)}>Has a problem</button><button className="btn ghost" disabled={busy} onClick={() => end("none")}>No answer</button></div></div></>}
    </>
  );
}
type Call = NonNullable<ReturnType<typeof useGet<"calls">>["data"]>[number];

/** Visits that lie in blocked time and must move. */
export function ToMove({ doctor }: { doctor: number }) {
  const { me } = useApp(), q = useGet("blocked", { doctor }), list = q.data ?? [], [on, setOn] = useState<number | null>(null), [moved, setMoved] = useState<Parameters<typeof Booked>[0] | null>(null), short = me.doctors.find((d) => d.id === doctor)?.short ?? "The doctor";
  if (moved) return <><Booked {...moved} back={undefined} />{list.length > 0 && <button className="btn ghost" onClick={() => setMoved(null)}>{plural(list.length, "more visit")} to move</button>}</>;
  return <><h2>Needs a new time</h2><Wait q={q}>{list.length ? <p>{short} is away at the time of {list.length === 1 ? "this visit" : `these ${list.length} visits`}.</p> : <Empty>Nothing is booked while {short} is away.</Empty>}
    <div className="rows">{list.slice(0, 10).map((a, n) => <Shift key={a.id} a={a} main={n === 0} on={on === a.id} set={(v) => setOn(v ? a.id : null)} done={setMoved} />)}</div>{list.length > 10 && <Empty>{list.length - 10} more come after these.</Empty>}</Wait></>;
}
function Shift({ a, main, on, set, done }: { a: Card; main: boolean; on: boolean; set: (v: boolean) => void; done: (r: { say: string; send: { patient: number; appt: number } }) => void }) {
  const mobile = useGet("visit", { id: a.id }).data?.mobile ?? "";
  return <div className="row tall"><span><b>{a.name}</b><span>{a.what}, {dmy(a.date)}, {clock(a.start)}</span></span><div className="acts reach"><Tel mobile={mobile} kind="btn small ghost" label={`Call ${a.name}, ${mobile}`}>Call</Tel>{!on && <button className={`btn small ${main ? "" : "ghost"}`} aria-label={`Move ${a.name}`} onClick={() => set(true)}>Move</button>}</div>{on && <div className="inset"><Move id={a.id} back={() => set(false)} done={done} /></div>}</div>;
}
