import { type FormEvent, useEffect, useRef, useState } from "react";
import type { AskCard } from "../core/asks";
import { rights } from "../core/access";
import type { Role } from "../core/words";
import { type Panel, useApp, useGet, useNow, useSend } from "./client";
import { ago, Area, called, Chips, Empty, Face, Field, Open, Tick, Wait, whole } from "./bits";
import { Icon } from "./icons";

// Asking a colleague for help, from any screen, and answering.

/** `about` says in a few words what goes along. `back` is where the person was before. */
export interface AskFrom { kind: "ask"; what?: "help" | "sale" | "refund" | "order"; to?: number | string; appt?: number; patient?: number; invoice?: string; item?: number; about?: string; say?: string; qty?: number; back?: Panel }

const TO: Record<string, string> = { "Anyone free": "anyone free", Owner: "the owner", Doctor: "the doctors", Reception: "reception", "Treatment staff": "the treatment staff", "Tenant doctor": "the tenant doctor" };
/** Where a request stands, in plain words for the person who made it. */
export function stand(a: AskCard): string {
  const who = called(a.taken) || "They";
  if (a.status === "open") return `Waiting for ${TO[a.to] ?? called(a.to)}`;
  if (a.status === "coming") return `${who} is coming`;
  const word = a.kind === "order" ? (a.yes ? `${who} has ordered it` : `${who}: not now`) : a.yes === null || (a.kind === "refund" && a.yes) ? "" : `${who}: ${a.yes ? "yes" : "no"}`;
  return word ? [word, a.answer].filter(Boolean).join(". ") : a.kind === "problem" && a.answer.startsWith(who) ? a.answer : `${who}: ${a.answer}`;
}
/** The round button in the header. It also says once when something urgent comes in, or when a colleague has answered. */
export function Help() {
  const { me, open, ring } = useApp(), d = useGet("asks").data, known = useRef<Set<string> | null>(null);
  // What a colleague is on the way for no longer waits for the others.
  const waits = (d?.waiting ?? []).filter((a) => a.status !== "coming" || a.taken === me.name), urgent = waits.filter((a) => a.urgent).length, said = d?.mine.filter((a) => a.status === "answered").length ?? 0;
  useEffect(() => {
    if (!d) return;
    const was = known.current;
    known.current = new Set([...d.waiting.map((a) => (a.status === "closed" ? `${a.id} gone` : `${a.id}`)), ...d.mine.map((a) => `${a.id} ${a.status}`)]);
    if (!was) return;
    const hurry = waits.find((a) => a.urgent && a.status !== "closed" && !was.has(`${a.id}`)), gone = waits.find((a) => a.status === "closed" && !was.has(`${a.id} gone`)), back = d.mine.find((a) => a.status !== "open" && a.taken !== me.name && !was.has(`${a.id} ${a.status}`));
    if (hurry) ring(`Urgent: ${hurry.title}`, { kind: "asks" }); else if (gone) ring(gone.title, { kind: "asks" }); else if (back) ring(stand(back), { kind: "asks" });
  }, [d]);
  const words = ["Help and requests", waits.length && `${waits.length} waiting`, urgent && `${urgent} urgent`, said && `${said} answered`].filter(Boolean).join(", ");
  return <button className="helper" aria-label={words} onClick={() => open({ kind: "asks" })}><Icon n="help" size={24} />{waits.length + said > 0 && <b>{waits.length + said}</b>}</button>;
}

const Mate = ({ name, job }: { name: string; job: string }) => <>{name}<small> {job}</small></>;
const READY: Record<Role, string[]> = {
  owner: ["Can you come to me?", "Can you check this with me?", "Please call the next patient"],
  doctor: ["Can you come to my room?", "Please call the next patient", "Can you check this with me?"],
  tenant: ["Can you come to my room?", "Please call the next patient", "Can you check this with me?"],
  reception: ["Can you come to the front desk?", "Can you talk to this patient?", "Can you check this with me?"],
  staff: ["Can you come to the skin care room?", "Please call the next patient", "Can you check this with me?"],
};
const FORM = {
  sale: { title: "Ask a doctor", go: "Ask a doctor", label: "What should the doctor know? (optional)" }, refund: { title: "Ask the owner to return money", go: "Ask the owner", label: "Why, and how much" }, order: { title: "Ask the owner to order", go: "Ask the owner", label: "Anything to add (optional)" },
};
const TEAM: Partial<Record<Role | "any", string>> = { owner: "The owner", doctor: "The doctors", reception: "Reception", staff: "The treatment staff" };
/** Whether what goes along opens for this job. A bill needs the money page and an item the stock page. */
const opens = (role: Role, a: AskFrom): boolean => (a.invoice ? rights(role).includes("money") : a.item ? rights(role).includes("stock") : a.appt !== undefined || rights(role).includes("patients"));
export function Ask({ from }: { from: AskFrom }) {
  const app = useApp(), { me, can } = app, what = from.what ?? "help", q = useGet(what === "help" ? "asks" : null), [to, setTo] = useState<number | string>(from.to ?? "any"), [say, setSay] = useState(from.say ?? ""), [qty, setQty] = useState(""), [urgent, setUrgent] = useState(false), [tied, setTied] = useState(true), [busy, run] = useSend();
  const about = from.about ?? (from.appt ? "This visit" : from.patient ? "This patient" : from.invoice ? `Bill ${from.invoice}` : from.item ? "This item" : ""), done = (r: unknown) => { if (r) { if (from.back) app.open(from.back); else app.close(); } };
  const send = (e: FormEvent) => { e.preventDefault(); void run(async () => done(what === "sale" ? await app.do("ask.sale", { patient: from.patient, item: from.item, say, qty: from.qty ?? 1 }) : what === "refund" ? await app.do("ask.refund", { invoice: from.invoice, say }) : what === "order" ? await app.do("ask.order", { item: from.item, say, ...(qty.trim() ? { qty: whole(qty) } : {}) })
    : await app.do("ask.make", { to, say, urgent, ...(tied ? { appt: from.appt, patient: from.patient, invoice: from.invoice, item: from.item } : {}) }))); };
  if (what !== "help") { const f = FORM[what]; return <form className="form" noValidate onSubmit={send}><h2>{f.title}</h2>{about && <p><b>{about}</b></p>}
    {what === "order" && <Field label="How many (optional)" inputMode="numeric" value={qty} set={setQty} />}<Area label={f.label} value={say} set={setSay} auto={what === "refund"} />
    <button className="btn" disabled={busy || (what === "refund" && say.trim().length < 3) || (qty.trim() !== "" && !whole(qty))}>{f.go}</button></form>; }
  const team = q.data?.team ?? [], short = (n: string) => (team.filter((t) => called(t.name) === called(n)).length > 1 ? n : called(n)), role = typeof to === "string" ? to : team.find((t) => t.id === to)?.role;
  // The page may name a job, not a person: then this job is one of the choices.
  const jobs = [["any", me.role === "tenant" ? "Reception or the owner" : "Anyone free"], ...(typeof from.to === "string" && from.to !== "any" ? [[from.to, { owner: "The owner", doctor: "Any doctor", reception: "Reception", staff: "Treatment staff" }[from.to] ?? from.to]] : [])] as [number | string, string][];
  const mate = team.find((t) => t.id === to), open = to === "any" ? "Whoever may see this can open it from your question." : role && !opens(role as Role, from) ? `${mate ? short(mate.name) : TEAM[role as Role] ?? "They"} can't open this, so describe it.` : "They can open it from your question.";
  return <Wait q={q}><form className="form" noValidate onSubmit={send}><h2>Ask for help</h2>
    <h3>Who should help?</h3><div className="whom"><Chips<number | string> from={[...jobs, ...team.map((t) => [t.id, <Mate key={t.id} name={short(t.name)} job={t.job} />] as const)]} value={to} set={setTo} label="Who should help" /></div>
    <Area label="What do you need?" value={say} set={setSay} {...((can("clinical") || can("session")) && (role === "any" || role === "reception") ? { hint: "Reception reads this too, so leave out allergies and the diagnosis." } : {})} />
    <div className="chips" role="group" aria-label="Ready sentences">{READY[me.role].map((x) => <button type="button" key={x} onClick={() => setSay(x)}>{x}</button>)}</div>
    {about && tied && <div className="row"><span><b>{about}</b><span role="status">{open}</span></span><button type="button" className="btn small ghost" aria-label={`Leave out: ${about}`} onClick={() => setTied(false)}>Leave out</button></div>}
    <Tick on={urgent} set={setUrgent}>It is urgent</Tick>
    <button className="btn" disabled={busy || say.trim().length < 2}>Send</button></form></Wait>;
}

type Way = "" | "answer" | "pass" | "no";
/** One request with what this person can do about it. Only one of a list is open at a time, so there is one next step on the screen. */
export function Request({ a, team = [], on = true, turn, bill = false }: { a: AskCard; team?: { id: number; name: string; job: string }[]; on?: boolean; turn?: () => void; bill?: boolean }) {
  const app = useApp(), { me, can } = app, now = useNow(), [way, setWay] = useState<Way>(""), [say, setSay] = useState(""), [more, setMore] = useState(false), [busy, run] = useSend();
  const act = (name: "ask.coming" | "ask.answer" | "ask.pass" | "ask.close", input: object = {}) => run(async () => { if (await app.do(name, { id: a.id, ...input })) { setWay(""); setSay(""); setMore(false); } });
  const top = <><Face name={a.by} /><span><b>{a.title}</b><span>{a.urgent && <em>Urgent. </em>}{a.kind === "help" ? a.byJob : called(a.by) === "The" ? a.by : called(a.by)}, {ago(a.made, now)}</span></span></>;
  const mine = a.status === "coming" && a.taken === me.name, write = <button type="button" className="btn ghost" onClick={() => setWay("answer")}>Answer</button>, seen = <button className="btn" disabled={busy} onClick={() => act("ask.close")}>Seen</button>;
  const day = /(\d\d)-(\d\d)-(\d{4})$/.exec(a.title);
  const link: [string, Panel] | null = a.appt ? [a.patientName ? `Open the visit of ${a.patientName}` : "Open the visit", { kind: "visit", id: a.appt }] : a.invoice && a.kind !== "refund" ? [`Open bill ${a.invoice}`, { kind: "bill", id: a.invoice }] : a.patient && can("patients") ? [`Open ${a.patientName}`, { kind: "person", id: a.patient }] : a.item ? [`Open ${a.itemName}`, { kind: "item", id: a.item }] : a.kind === "cash" && day ? ["Open the closing", { kind: "closeday", date: `${day[3]}-${day[2]}-${day[1]}` }] : null;
  // The person who asked no longer needs it. Whoever was on the way only has to know.
  const over = a.status === "closed";
  return <li className="request">
    {turn ? <button className="top" aria-expanded={on} onClick={turn}>{top}</button> : <div className="top">{top}</div>}
    {a.say && <p>{a.say}</p>}
    {on && over && seen}
    {on && !over && <>
      {a.cannot && <p className="hush">{a.cannot}.</p>}
      {link && !bill && <button className="link" onClick={() => app.open(link[1])}>{link[0]}</button>}
      {a.status === "coming" && !mine && <p className="hush">{called(a.taken)} is coming.</p>}
      {!a.canAnswer ? null : way === "answer" || way === "no" ? <form className="stack" onSubmit={(e) => { e.preventDefault(); void act("ask.answer", { say, ...(way === "no" ? { yes: false } : {}) }); }}><Area auto label={way === "no" ? "Why not?" : a.kind === "question" ? "What did you tell the patient?" : "Your answer"} {...(a.kind === "question" ? { hint: "Call the patient first. This stays in the record." } : {})} value={say} set={setSay} /><div className="two"><button className="btn" disabled={busy || say.trim().length < 2}>Send</button><button type="button" className="btn ghost" onClick={() => setWay("")}>Back</button></div></form>
        : way === "pass" ? <div className="stack"><p><b>Who should do it?</b></p><div className="chips whom" role="group" aria-label="Pass it to">{[["any", "Anyone free"] as const, ...team.filter((t) => t.name !== a.by).map((t) => [t.id, <Mate key={t.id} name={called(t.name)} job={t.job} />] as const)].map(([k, t]) => <button key={k} disabled={busy} onClick={() => act("ask.pass", { to: k })}>{t}</button>)}</div><button className="btn ghost" onClick={() => setWay("")}>Back</button></div>
        : a.kind === "help" ? <div className="stack">{mine ? <button className="btn" disabled={busy} onClick={() => act("ask.answer", { say: "It is done" })}>It is done</button> : a.status === "open" && <button className="btn" disabled={busy} onClick={() => act("ask.coming")}>I'm coming</button>}<div className="two">{write}<button className="btn ghost" onClick={() => setWay("pass")}>Someone else</button></div></div>
        : a.yesNo ? <div className="stack">{more && <Area auto label="A few words with your answer" value={say} set={setSay} />}<div className="two"><button className="btn" disabled={busy} onClick={() => act("ask.answer", { yes: true, say })}>{a.kind === "order" ? "I have ordered it" : "Yes"}</button><button className="btn ghost" disabled={busy} onClick={() => act("ask.answer", { yes: false, say })}>{a.kind === "order" ? "Not now" : "No"}</button></div>{!more && <button className="link" onClick={() => setMore(true)}>Add a few words</button>}</div>
        : a.kind === "refund" ? <div className="two">{!bill && a.invoice && <Open quiet={false} to={{ kind: "bill", id: a.invoice }}>Open the bill</Open>}<button className="btn ghost" onClick={() => setWay("no")}>{bill ? "Say no" : "No"}</button></div>
        : a.kind === "question" ? <button className="btn" onClick={() => setWay("answer")}>Answer</button>
        : a.kind === "reaction" || a.kind === "cash" ? <div className="two">{seen}{write}</div> : seen}
    </>}
  </li>;
}
/** Everything that waits for me, and the answers to what I asked. */
export function Asks({ first }: { first?: number | undefined }) {
  const app = useApp(), q = useGet("asks"), d = q.data, [at, setAt] = useState<number | null>(first ?? null), [busy, run] = useSend();
  if (!d) return <Wait q={q}>{null}</Wait>;
  // The first one is open until another is chosen. 0 means that all are closed.
  const on = at === 0 || d.waiting.some((a) => a.id === at) ? at : d.waiting[0]?.id;
  return <><h2>Help and requests</h2>
    <Open to={{ kind: "ask" }} icon="plus" quiet={d.waiting.length > 0}>Ask a colleague</Open>
    <h3>For you</h3>{d.waiting.length ? <ul className="stack">{d.waiting.map((a) => <Request key={a.id} a={a} team={d.team} on={a.id === on} {...(d.waiting.length > 1 ? { turn: () => setAt(a.id === on ? 0 : a.id) } : {})} />)}</ul> : <Empty>Nothing waits for you.</Empty>}
    {d.mine.length > 0 && <><h3>What you asked</h3><ul className="rows">{d.mine.map((a) => { const text = a.kind === "help" ? a.say : a.title; return <li className="row tall" key={a.id}><span><b>{text}</b><span>{a.urgent && a.status !== "answered" && <em>Urgent. </em>}{stand(a)}</span></span>
      {a.kind === "sale" && a.yes && a.patient && a.item && <Open to={{ kind: "sell", who: a.patient, item: a.item }}>Make the bill</Open>}
      {a.status === "answered" ? <button className="btn small" aria-label={`Done: ${text}`} disabled={busy} onClick={() => run(() => app.do("ask.close", { id: a.id }))}>Done</button> : ["help", "sale", "refund", "order"].includes(a.kind) && <button className="btn small ghost" aria-label={`${a.status === "coming" ? "It is done" : "Take it back"}: ${text}`} disabled={busy} onClick={() => run(() => app.do("ask.close", { id: a.id }))}>{a.status === "coming" ? "It is done" : "Take it back"}</button>}</li>; })}</ul></>}
  </>;
}
