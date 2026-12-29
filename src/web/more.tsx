import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { addDays, daysFrom, dmy, inr, plural } from "../core/kit";
import { type Export, EXPORTS, MODES } from "../core/words";
import { save, useApp, useGet, useNow, useOnce, useSend } from "./client";
import { Because, Chips, Choose, Count, DateBox, Empty, Face, Field, Area, Form, More as Fold, Open, paise, same, springy, Tick, useNarrow, Wait, waLink, Who } from "./bits";
import { PatientForm, Ring } from "./people";
import { Admin, ADMIN } from "./admin";
import { Reach, Tel } from "./desk";
import { Icon, type IconName } from "./icons";
import { wished, wishOf } from "./steps";

// Everything that is not part of every hour: enquiries, calls, packages, members, referrals, reports and money out.

const PLACES = [
  ["leads", "Enquiries", "leads"], ["calls", "Calls", "follow"], ["packages", "Packages", "money"], ["members", "Members", "money"], ["referrals", "Referrals", "leads"], ["reports", "Reports", "owner"], ["spending", "Money out", "owner"],
] as const;
const ICONS: Record<string, IconName> = { leads: "people", calls: "calls", packages: "today", members: "check", referrals: "you", reports: "money", spending: "money", team: "you", settings: "lock", backup: "lock", record: "info" };
export function More({ at }: { at: string | undefined }) {
  const { can, go } = useApp(), all = [...PLACES, ...ADMIN].filter((p) => can(p[2])), here = all.find((p) => p[0] === at)?.[0] ?? all[0]?.[0];
  const view: Record<string, ReactNode> = { leads: <Leads />, calls: <Calls />, packages: <Packages />, members: <Members />, referrals: <Referrals />, reports: <Reports />, spending: <Spending /> };
  // A phone shows the list of places first. One tap opens a place, and one tap goes back.
  if (useNarrow()) { const on = all.find((p) => p[0] === at); return on ? <><div className="back-top"><button className="btn small ghost" onClick={() => go("more")}><Icon n="back" size={20} />More</button><h2>{on[1]}</h2></div>{view[on[0]] ?? <Admin at={on[0]} />}</> : <div className="places">{all.map(([k, t]) => <button key={k} onClick={() => go(`more/${k}`)}><Icon n={ICONS[k] ?? "more"} size={26} /><b>{t}</b></button>)}</div>; }
  return <><nav className="tabs" aria-label="More" ref={(el) => { const on = el?.querySelector<HTMLElement>("[aria-current]"); if (el && on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2; }}>{all.map(([k, t]) => <button key={k} aria-current={k === here ? "page" : undefined} onClick={() => go(`more/${k}`)}>{k === here && <motion.i layoutId="tab" className="blob" />}<span>{t}</span></button>)}</nav>{view[here ?? ""] ?? <Admin at={here ?? ""} />}</>;
}

// ---------- enquiries ----------
const STEPS = [["new", "New"], ["contacted", "Contacted"], ["booked", "Booked"], ["visited", "Visited"], ["converted", "Patients now"], ["lost", "Lost"]] as const;
function Leads() {
  const { open } = useApp(), q = useGet("leads"), all = q.data?.list ?? [];
  return (
    <Wait q={q}><div className="bar-top"><p className="hush">{plural(all.filter((l) => !["converted", "lost"].includes(l.status)).length, "open enquiry", "open enquiries")}</p><button className="btn ghost flat" onClick={() => open({ kind: "send" })}><Icon n="calls" />Message people</button><button className="btn" onClick={() => open({ kind: "lead" })}><Icon n="plus" />New enquiry</button></div>
      <div className="lanes" data-part="Enquiries">{STEPS.map(([k, t]) => { const list = all.filter((l) => l.status === k); return <section className="zone" key={k}><h2>{t} <Count value={list.length} /></h2><div className="lane">{list.map((l) => <motion.button layout layoutId={`lead-${l.id}`} key={l.id} className="token" onClick={() => open(l.patient ? { kind: "person", id: l.patient } : l.service && l.status !== "lost" ? { kind: "confirm", lead: l.id } : { kind: "lead", id: l.id })}><Face name={l.name} tone={l.late ? "coral" : "sand"} /><span className="who"><b>{l.name}</b>{l.service && !l.patient ? <><span>{l.interest}</span><span>{wishOf(l)}</span></> : <span>{l.late ? "Answer today" : l.next ? `Next ${dmy(l.next).slice(0, 5)}` : l.interest}</span>}{l.tries > 0 && !l.patient && <span>{called(l.tries)}</span>}</span></motion.button>)}</div></section>; })}</div></Wait>
  );
}
const called = (tries: number): string => `Called ${tries === 1 ? "once" : `${tries} times`}, no answer`;
export function LeadPanel({ id }: { id?: number | undefined }) {
  const q = useGet("leads"), l = id === -1 ? [...(q.data?.list ?? [])].sort((a, b) => b.id - a.id)[0] : q.data?.list.find((x) => x.id === id);
  if (id && !l) return <Wait q={q}><Empty>That enquiry was not found.</Empty></Wait>;
  return <LeadForm key={l?.id ?? id ?? 0} l={l} />;
}
type Lead = NonNullable<ReturnType<typeof useGet<"leads">>["data"]>["list"][number];
function LeadForm({ l }: { l: Lead | undefined }) {
  const app = useApp(), now = useNow().date, { me } = app, [f, setF] = useState({ name: l?.name ?? "", mobile: l?.mobile ?? "", interest: l?.interest ?? "", source: l?.source ?? "WhatsApp", next: l?.next ?? now, note: l?.note ?? "" }), [offers, setOffers] = useState(l?.offers ?? false), [asking, setAsking] = useState(false), [busy, run] = useSend(), s = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return (
    <>
      {l && <><div className="tone-sand"><Face name={l.name} big tone="sand" /></div><h2>{l.name}</h2><p>{l.mobile}<br />{l.interest}{l.service && `. ${wishOf(l)}`}{l.tries > 0 && <><br />{called(l.tries)}</>}</p>
        <div className="stack">{!asking && <button className="btn" onClick={() => app.open({ kind: "confirm", lead: l.id })}>{l.service ? "Confirm this request" : "Book a visit"}</button>}
          {!l.patient && l.status !== "lost" ? <Reach l={l} asking={setAsking} /> : <Tel mobile={l.mobile}><Icon n="calls" size={20} />Call</Tel>}
          <Open to={{ kind: "message", lead: l.id, name: l.name, mobile: l.mobile }}>WhatsApp</Open>
          <Fold say="Where this stands"><Chips from={STEPS.filter((x) => x[0] !== "converted")} value={l.status as "new"} set={(v) => void app.do("lead.status", { id: l.id, status: v })} label="Where this stands" /><Open to={{ kind: "convert", id: l.id }}>Make a patient without a visit</Open></Fold></div></>}
      <Details l={l}><Form title={l ? "" : "New enquiry"} busy={busy} go="Save" send={() => run(async () => { if (await app.do("lead.save", { ...(l ? { id: l.id } : {}), ...f, offers })) app.close(); })}>
        <Field label="Name" value={f.name} set={s("name")} /><Field label="Mobile, 10 digits" inputMode="tel" value={f.mobile} set={s("mobile")} /><Field label="Interested in" value={f.interest} set={s("interest")} />
        <Choose label="Where they came from" value={f.source} set={s("source")} from={same(me.settings.sources)} /><Field label="Next step on" type="date" value={f.next} set={s("next")} /><Area label="Note" value={f.note} set={s("note")} /><Tick on={offers} set={setOffers}>Agrees to offers by message</Tick></Form></Details>
    </>
  );
}
/** What was written down stands behind one tap. A new enquiry starts with it. */
function Details({ l, children }: { l: Lead | undefined; children: ReactNode }) { return l ? <Fold say="Change the details">{children}</Fold> : children; }
export function Convert({ id }: { id: number }) {
  const app = useApp(), l = useGet("leads").data?.list.find((x) => x.id === id);
  return l ? <PatientForm lead={l} done={(p) => app.open({ kind: "book", who: p })} /> : <Empty>One moment…</Empty>;
}
/** Fills a template with the name and opens WhatsApp. The person presses send there. An enquiry was never treated here, so it starts with the text for an enquiry. */
export function Message({ name, mobile, lead = false }: { name: string; mobile: string; lead?: boolean }) {
  const { me } = useApp(), all = useGet("leads").data?.messages.filter((m) => !m.promo), enquiry = (m: { name: string }) => /enquir/i.test(m.name), list = [...(all ?? [])].sort((a, b) => (lead ? Number(enquiry(b)) - Number(enquiry(a)) : 0)), [text, setText] = useState<string | null>(null), fill = (b: string) => b.replaceAll("{name}", name.split(" ")[0] ?? name).replaceAll("{clinic}", me.settings.clinic), body = text ?? (all ? fill((lead ? list.find(enquiry) : list[0])?.body ?? "Hello {name}, this is {clinic}.") : "");
  return <><h2>Message {name}</h2><div className="chips" role="group" aria-label="Which message">{list.map((m) => <button key={m.id} aria-pressed={body === fill(m.body)} onClick={() => setText(fill(m.body))}>{m.name}</button>)}</div><Area label="Message" rows={5} value={body} set={setText} /><a className="btn" href={waLink(mobile, body)} target="_blank" rel="noreferrer">Open WhatsApp</a><p className="hush">This opens WhatsApp for {mobile} with the text filled in. Nothing is sent until you press send there.{me.settings.demo ? " Demo numbers do not exist, so WhatsApp will say so." : ""}</p></>;
}
/** A list to go through one by one. Offers show only the people who agreed to them. */
export function SendMany() {
  const { me } = useApp(), list = useGet("leads").data?.messages ?? [], [pick, setPick] = useState<number | null>(null), m = list.find((x) => x.id === pick) ?? list[0], who = useGet(m ? "audience" : null, { promo: m?.promo ?? false }).data, [done, setDone] = useState<string[]>([]), [q, setQ] = useState("");
  return <><h2>Message people</h2><Chips from={list.map((x) => [x.id, x.name] as const)} value={m?.id ?? null} set={(v) => { setPick(v); setDone([]); }} label="Which message" />{m && <p className="text">{m.body.replaceAll("{clinic}", me.settings.clinic)}</p>}
    <p className="hush">{m?.promo ? `An offer. Only the ${plural(who?.length ?? 0, "person", "people")} who agreed to offers are listed.` : "Not an offer, so everyone is listed. Message only people it concerns."}</p><Field label="Find in the list" value={q} set={setQ} />
    <div className="rows">{who?.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 100).map((p) => <a key={p.key} className={`row ${done.includes(p.key) ? "ok" : ""}`} href={waLink(p.mobile, (m?.body ?? "").replaceAll("{name}", p.name.split(" ")[0] ?? "").replaceAll("{clinic}", me.settings.clinic))} target="_blank" rel="noreferrer" onClick={() => setDone((o) => [...o, p.key])}><span><b>{p.name}</b><span>{p.from}, {p.mobile}</span></span><strong>{done.includes(p.key) ? "Opened" : "Open"}</strong></a>)}</div></>;
}

// ---------- calls ----------
function Calls() {
  const app = useApp(), now = useNow().date, q = useGet("calls"), list = q.data ?? [], how = (f: { id: number }) => () => app.open({ kind: "outcome", call: f.id });
  return <Wait q={q}><div className="bar-top"><p className="hush">{list.length ? `${plural(list.length, "call")}. The oldest is on top.` : "Nobody to call today."}</p><button className={list.length ? "btn ghost" : "btn"} onClick={() => app.open({ kind: "call" })}><Icon n="plus" />Remind to call</button></div>
    {list.length > 0 && <div className="panel rows" data-part="Calls">{list.map((f, n) => { const day = f.kind === "move" ? wished(f.why).day : null; return <motion.div layout key={f.id} className="row tall"><button className="say" onClick={() => app.open({ kind: "person", id: f.patient })}><b>{f.name}</b><span>{f.why}{f.date < now ? `, since ${dmy(f.date)}` : ""}</span></button>
      <div className="acts reach"><Tel mobile={f.mobile} kind={`btn small ${n ? "ghost" : ""}`} label={`Call ${f.name}, ${f.mobile}`}>Call<span className="wideonly">{f.mobile}</span></Tel>{day && day >= now && <button className="btn small ghost" onClick={how(f)}>Move to {dmy(day).slice(0, 5)}</button>}<button className="btn small ghost" aria-label={`How did it go? The call with ${f.name}, about: ${f.why}`} onClick={how(f)}>How did it go?</button></div></motion.div>; })}</div>}</Wait>;
}
export function CallPanel({ patient }: { patient?: number | undefined }) {
  const app = useApp(), now = useNow().date, [who, setWho] = useState<number | null>(patient ?? null), [why, setWhy] = useState(""), [on, setOn] = useState(addDays(now, 7)), [busy, run] = useSend();
  return <Form title="Remind to call" busy={busy} go="Save" off={who === null} send={() => run(async () => { if (await app.do("call.add", { patient: who, why, date: on })) app.close(); })}><Who id={who} set={(id) => setWho(id)} /><Field label="What to call about" value={why} set={setWhy} /><Chips from={[[1, "Tomorrow"], [7, "1 week"], [30, "1 month"]] as const} value={daysFrom(now, on) as 7} set={(n) => setOn(addDays(now, n))} label="When" /><Field label="Date" type="date" value={on} set={setOn} /></Form>;
}

// ---------- packages, members, referrals ----------
function Packages() {
  const { open } = useApp(), q = useGet("packages"), list = q.data ?? [];
  return <Wait q={q}><div className="bar-top"><p className="hush">{plural(list.length, "package")} with sessions left. The first to end is on top.</p><button className="btn" onClick={() => open({ kind: "packsell" })}><Icon n="plus" />Sell a package</button></div>
    <div className="tiles" data-part="Packages">{list.map((k) => <button key={k.id} className={`plain ${k.days < 0 ? "late" : ""}`} onClick={() => open({ kind: "pack", id: k.id, patient: k.patient })}><Ring k={{ ...k, name: k.person }}><br />{k.name}</Ring></button>)}</div>{list.length === 0 && <Empty>No open packages.</Empty>}</Wait>;
}
function Members() {
  const app = useApp(), q = useGet("members"), list = q.data ?? [];
  return <Wait q={q}><div className="bar-top"><p className="hush">{plural(list.length, "member")}</p><button className="btn" onClick={() => app.open({ kind: "join" })}><Icon n="plus" />New member</button></div>
    <div className="panel rows" data-part="Members">{list.map((m) => <div className="row tall" key={m.id}><button className="say" onClick={() => app.open({ kind: "person", id: m.patient })}><b>{m.person}</b><span>{m.plan}, {inr(m.paise)} a month. {m.status === "paused" ? "Paused" : m.late ? `Ended ${dmy(m.paid_to)}` : `Paid until ${dmy(m.paid_to)}`}{m.uses.map((u) => `. ${u.name}: ${u.used} of ${u.qty} used`).join("")}</span></button>
      <div className="acts">{m.status === "active" && <button className="btn small" aria-label={`Renew: ${m.person}`} onClick={async () => { const r = await app.do("member.renew", { id: m.id }); if (r) app.open({ kind: "bill", id: r.id }); }}>Renew</button>}<button className="btn small ghost" aria-label={`${m.status === "paused" ? "Start again" : "Pause"}: ${m.person}`} onClick={() => void app.do("member.pause", { id: m.id })}>{m.status === "paused" ? "Start again" : "Pause"}</button><Because ask="Cancel" of={m.person} go="Cancel membership" send={(why) => app.do("member.cancel", { id: m.id, why })} /></div></div>)}{list.length === 0 && <Empty>No members yet.</Empty>}</div></Wait>;
}
function Referrals() {
  const app = useApp(), q = useGet("referrals"), list = q.data ?? [], on = app.me.settings.referralOffers, [link, setLink] = useState<number | null>(null);
  return <Wait q={q}><div className="bar-top"><p className="hush">{on ? "Offers and samples are on. One for each person, on a flyer of the last 30 days." : "Offers and samples are off, because the advertising rules of October 2026 bar them. The owner can change this in Settings."}</p><button className="btn" onClick={() => app.open({ kind: "refer" })}><Icon n="plus" />New referral</button></div>
    <div className="panel rows" data-part="Referrals">{list.map((r) => <div className="row tall" key={r.id}><span><b>{r.name}</b><span>From {r.short}, {dmy(r.date)}{r.note && `. ${r.note}`}{r.offer && `. Offer: ${r.offer}`}{r.sample && `. Sample: ${r.sample}`}</span><span>{r.patient ? `${plural(r.visits, "visit")}, ${inr(r.paise)} paid since` : "Not a patient yet"}</span></span>{r.patient ? <button className="btn small ghost" onClick={() => app.open({ kind: "person", id: r.patient ?? 0 })}>Open patient</button> : link === r.id ? <Who id={null} set={(id) => { if (id) void app.do("referral.link", { id: r.id, patient: id }).then(() => setLink(null)); }} /> : <button className="btn small ghost" onClick={() => setLink(r.id)}>Link to a patient</button>}</div>)}{list.length === 0 && <Empty>No referrals yet.</Empty>}</div></Wait>;
}
export function Refer() {
  const app = useApp(), now = useNow().date, docs = app.me.doctors.filter((d) => d.tenant), on = app.me.settings.referralOffers, [f, setF] = useState({ doctor: String(docs[0]?.id ?? ""), name: "", mobile: "", note: "", flyer: now, offer: "", sample: "" }), [busy, run] = useSend(), s = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return <Form title="New referral" busy={busy} go="Save" send={() => run(async () => { if (await app.do("referral.add", { ...f, doctor: Number(f.doctor) || null })) app.close(); })}><Choose label="Tenant doctor" value={f.doctor} set={s("doctor")} from={docs.map((d) => [String(d.id), d.short])} /><Field label="Name" value={f.name} set={s("name")} /><Field label="Mobile, 10 digits" inputMode="tel" value={f.mobile} set={s("mobile")} /><Field label="Note" value={f.note} set={s("note")} />
    {on && <><Field label="Date on the flyer" type="date" value={f.flyer} set={s("flyer")} hint="Good for 30 days" /><Field label="Offer claimed" value={f.offer} set={s("offer")} /><Field label="Sample given" value={f.sample} set={s("sample")} /></>}</Form>;
}

// ---------- reports ----------
function useRange(): [string, string, ReactNode] {
  const now = useNow().date, [r, setR] = useState<[string, string]>([addDays(now, -29), now]), m = `${now.slice(0, 8)}01`, last = addDays(m, -1);
  const set: [string, [string, string]][] = [["Today", [now, now]], ["7 days", [addDays(now, -6), now]], ["30 days", [addDays(now, -29), now]], ["This month", [m, now]], ["Last month", [`${last.slice(0, 8)}01`, last]]];
  return [r[0], r[1], <div className="range" key="range"><Chips from={set.map((x) => [x[0], x[0]] as const)} value={set.find((x) => x[1][0] === r[0] && x[1][1] === r[1])?.[0] ?? null} set={(k) => { const x = set.find((y) => y[0] === k); if (x) setR(x[1]); }} label="Which days" /><DateBox label="From" value={r[0]} max={r[1]} set={(v) => v && v <= r[1] && setR([v, r[1]])} /><DateBox label="Until" value={r[1]} min={r[0]} set={(v) => v && v >= r[0] && setR([r[0], v])} /></div>];
}
function Bars({ title, list, more }: { title: string; list: { name: string; paise: number }[]; more?: string }) {
  const top = Math.max(1, ...list.map((x) => x.paise)), play = useOnce(`bars-${title}`);
  return <section className="panel"><h2>{title}</h2><ul className="hbars">{list.map((x) => <li key={x.name}><span>{x.name}</span><b>{inr(x.paise)}</b><i><motion.i initial={play ? { scaleX: 0 } : false} animate={{ scaleX: x.paise / top }} transition={springy} /></i></li>)}</ul>{list.length === 0 && <Empty>Nothing in these days.</Empty>}{more && <p className="hush">{more}</p>}</section>;
}
const pct = (a: number, b: number) => (a + b ? `${Math.round((a / (a + b)) * 100)}%` : "0%");
function Reports() {
  const app = useApp(), [from, to, range] = useRange(), q = useGet("report", { from, to }), r = q.data;
  const out = async (what: Export) => { const f = await app.do("export", { what, from, to }); if (f) save(f.name, new Blob([f.csv], { type: "text/csv" })); };
  return <>{range}<Wait q={q}>{r && <div className="report" data-part="Reports">
    <section className="panel wide"><div className="nums"><p><Count value={r.billed} money /><span>billed</span></p><p><Count value={r.collected} money /><span>collected</span></p><p><Count value={r.dues} money /><span>due, all days</span></p><p><Count value={r.left} money /><span>left after money out</span></p></div><Chart days={r.days} /></section>
    <Bars title="By treatment" list={r.treatments} more="Billed, less discounts and credits." /><Bars title="By source" list={r.sources} more="How the patients heard of the clinic." />
    <section className="panel"><h2>Patients and visits</h2><dl className="facts"><div><dt>New patients seen</dt><dd>{r.fresh}</dd></div><div><dt>Came again</dt><dd>{r.repeat}</dd></div><div><dt>Visits done</dt><dd>{r.done}</dd></div><div><dt>Did not come</dt><dd>{r.missed}, {pct(r.missed, r.done)}</dd></div><div><dt>Enquiries</dt><dd>{r.leads}</dd></div><div><dt>Became patients</dt><dd>{r.won}, {pct(r.won, r.leads - r.won)}</dd></div></dl></section>
    <section className="panel"><h2>What the clinic owes and holds</h2><dl className="facts"><div><dt>Unused package sessions</dt><dd>{inr(r.liability)}</dd></div><div><dt>Stock you can use</dt><dd>{inr(r.stock)}</dd></div><div><dt>Expires within 90 days</dt><dd>{inr(r.soon)}</dd></div><div><dt>Expired stock</dt><dd>{inr(r.expired)}</dd></div><div><dt>Room rent received</dt><dd>{inr(r.rent)}</dd></div><div><dt>Payouts</dt><dd>{inr(r.payouts)}</dd></div></dl></section>
    <Bars title="Expenses" list={r.expenses} />
    <section className="panel"><h2>Take it to a spreadsheet</h2><p className="hush">CSV files for the days above. The record notes who exported.</p><div className="chips">{(Object.keys(EXPORTS) as Export[]).map((k) => <button key={k} onClick={() => void out(k)}>{EXPORTS[k]}</button>)}</div></section></div>}</Wait></>;
}
/** Billed and collected, side by side for each day. Long ranges are grouped by week. */
function Chart({ days }: { days: { date: string; billed: number; collected: number }[] }) {
  const size = days.length > 92 ? 30 : days.length > 31 ? 7 : 1, g = Array.from({ length: Math.ceil(days.length / size) }, (_, k) => { const d = days.slice(k * size, k * size + size); return { from: d[0]?.date ?? "", to: d.at(-1)?.date ?? "", billed: d.reduce((t, x) => t + x.billed, 0), collected: d.reduce((t, x) => t + x.collected, 0) }; }), top = Math.max(1, ...g.flatMap((d) => [d.billed, d.collected])), [on, setOn] = useState<number | null>(null), x = on === null ? null : g[on];
  return <figure className="chart"><figcaption className="key"><span><i className="m1" />Billed</span><span><i className="m2" />Collected</span><b>{x ? `${dmy(x.from)}${x.to !== x.from ? ` to ${dmy(x.to)}` : ""}: ${inr(x.billed)} billed, ${inr(x.collected)} collected` : `Highest ${inr(top)}`}</b></figcaption><div className="cols2" onPointerLeave={() => setOn(null)}>{g.map((d, k) => <button key={d.from} aria-label={`${dmy(d.from)}: ${inr(d.billed)} billed, ${inr(d.collected)} collected`} className={on === k ? "on" : ""} onPointerEnter={() => setOn(k)} onFocus={() => setOn(k)}><i className="m1" style={{ height: `${(d.billed / top) * 100}%` }} /><i className="m2" style={{ height: `${(Math.max(0, d.collected) / top) * 100}%` }} /></button>)}</div><div className="ends"><span>{dmy(g[0]?.from ?? "")}</span><span>{dmy(g.at(-1)?.to ?? "")}</span></div></figure>;
}
function Spending() {
  const app = useApp(), [from, to, range] = useRange(), q = useGet("expenses", { from, to }), list = q.data ?? [], sum = (k: string) => list.filter((e) => e.kind === k && !e.cancelled).reduce((t, e) => t + e.paise, 0);
  return <><div className="bar-top">{range}<button className="btn" onClick={() => app.open({ kind: "expense" })}><Icon n="plus" />Add</button></div><Wait q={q}><div className="nums strip"><p><Count value={sum("expense")} money /><span>expenses</span></p><p><Count value={sum("payout")} money /><span>payouts</span></p><p><Count value={sum("rent")} money /><span>rent received</span></p></div>
    <div className="panel rows" data-part="Money out">{list.map((e) => <div className={`row tall ${e.cancelled ? "struck" : ""}`} key={e.id}><span><b>{e.category}{e.payee && `, ${e.payee}`}</b><span>{dmy(e.date)}, {e.mode}{e.note && `, ${e.note}`}{e.cancelled && `. Cancelled: ${e.cancelled}`}</span></span><strong>{e.kind === "rent" ? "+" : ""}{inr(e.paise)}</strong>{!e.cancelled && <Because ask="Cancel" go="Cancel entry" send={(why) => app.do("expense.cancel", { id: e.id, why })} />}</div>)}{list.length === 0 && <Empty>Nothing in these days.</Empty>}</div></Wait></>;
}
export function Expense() {
  const app = useApp(), now = useNow().date, { me } = app, [kind, setKind] = useState<"expense" | "payout" | "rent">("expense"), [f, setF] = useState({ category: me.settings.expenseKinds[0] ?? "", payee: "", amount: "", date: now, note: "" }), [mode, setMode] = useState("UPI"), [busy, run] = useSend(), s = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v }), docs = me.doctors.filter((d) => (kind === "rent" ? d.tenant : true));
  return <Form title="Money out, or rent in" busy={busy} go="Save" send={() => run(async () => { if (await app.do("expense.add", { kind, ...f, paise: paise(f.amount), mode })) app.close(); })}><Chips from={[["expense", "Expense"], ["payout", "Payout"], ["rent", "Rent received"]] as const} value={kind} set={(k) => { setKind(k); setF({ ...f, payee: "" }); }} label="Kind" />
    {kind === "expense" ? <><Choose label="Category" value={f.category} set={s("category")} from={same(me.settings.expenseKinds)} /><Field label="Paid to" value={f.payee} set={s("payee")} /></> : <Choose label={kind === "rent" ? "From" : "Paid to"} value={f.payee} set={s("payee")} none="Choose" from={[...docs.map((d) => [d.name, d.name] as const), ...(kind === "payout" ? [["Staff", "Staff"] as const] : [])]} />}
    <Field label="Amount in rupees" inputMode="decimal" value={f.amount} set={s("amount")} /><Chips from={same(MODES)} value={mode as "UPI"} set={setMode} label="Mode" /><Field label="Date" type="date" value={f.date} set={s("date")} /><Field label="Note" value={f.note} set={s("note")} /></Form>;
}
