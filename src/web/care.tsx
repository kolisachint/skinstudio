import { motion } from "motion/react";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { STATUS } from "../core/words";
import type { Slip } from "../core/flow";
import { addDays, addMonth, clock, dmy, plural, weekday } from "../core/kit";
import { type Panel, useApp, useGet, useNow, useSend } from "./client";
import { Allergy, Area, Because, Chips, Days, Empty, Face, Field, first, Form, More, Open, Tick, Wait } from "./bits";
import { Path, step } from "./floor";
import { Icon, type IconName } from "./icons";
import { Ring } from "./people";

// One visit, and what the doctor and the treatment staff do around it.

export interface Step { say: string; go: Panel | (() => unknown); icon?: IconName; off?: boolean }
/** One clear step, then at most one pair, and the rest behind one tap. */
export function Steps({ main, side, more, say }: { main: Step | null; side: Step[]; more?: ReactNode; say: string }) {
  const { open } = useApp(), [busy, run] = useSend(), pair = side.slice(0, 2), rest = side.slice(2);
  const one = (s: Step, quiet: boolean) => <button type="button" key={s.say} className={`btn ${quiet ? "ghost" : ""}`} disabled={busy || s.off} onClick={() => { const { go } = s; if (typeof go === "function") void run(async () => { await go(); }); else open(go); }}>{s.icon && <Icon n={s.icon} size={20} />}{s.say}</button>;
  return <>{main && one(main, false)}{pair.length > 0 && <div className="two">{pair.map((s) => one(s, true))}</div>}{(rest.length > 0 || more) && <More say={say}>{rest.map((s) => one(s, true))}{more}</More>}</>;
}
/** A field with its own error beside it. Each press of the button (`n`) moves to the field that needs something. */
export function Need({ n, bad, children }: { n: number; bad: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), id = useId(), on = n > 0 && bad !== "";
  useEffect(() => { if (on) box.current?.querySelector<HTMLElement>("input,textarea,button")?.focus(); }, [n]);
  // The error belongs to the field, or to the group of choices, also for people who listen.
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("input,textarea,button"), of = el?.localName === "button" ? el.closest<HTMLElement>("[role=group]") ?? el : el;
    if (!on || !of) return;
    of.setAttribute("aria-describedby", id); if (of === el && el.localName !== "button") of.setAttribute("aria-invalid", "true");
    return () => { of.removeAttribute("aria-describedby"); of.removeAttribute("aria-invalid"); };
  }, [on, id]);
  return <div className="stack" ref={box}>{children}{on && <p className="warn" role="alert" id={id}>{bad}</p>}</div>;
}
/** Asks someone else about this, and comes back to the same place. What was typed there stays. */
export function Colleague({ appt, patient, about, back }: { appt?: number | undefined; patient: number; about: string; back: Panel }) { const { open } = useApp(); return <button type="button" className="link" onClick={() => open({ kind: "ask", what: "help", ...(appt ? { appt } : {}), patient, about, back })}>Ask a colleague</button>; }
/** Says that the text of a form is from before, and offers an empty form. */
export function Kept({ on, again }: { on: boolean; again: () => void }) { return on ? <p className="hush">What you typed before is still here. <button type="button" className="link" onClick={again}>Start again</button></p> : null; }
type Supply = { name: string; warn: string };
/** Supplies that this patient is allergic to. The words say it, not only the colour. */
export function Careful({ of }: { of: Supply[] }) { const bad = of.filter((u) => u.warn); return bad.length ? <p className="allergy"><Icon n="alert" size={20} /><span>{bad.map((u) => `${u.name}: ${u.warn.charAt(0).toLowerCase()}${u.warn.slice(1)}`).join(". ")}</span></p> : null; }
/** A heading that takes the focus when a panel changes under someone's hand. */
function Lead({ children }: { children: ReactNode }) { const at = useRef<HTMLHeadingElement>(null); useEffect(() => at.current?.focus(), []); return <h3 ref={at} tabIndex={-1}>{children}</h3>; }
/** Hydrafacial, 4 sessions, 05-01-2027. */
export const planned = (s: Slip): string => [s.what, s.sessions > 1 ? plural(s.sessions, "session") : "", s.today ? "today" : s.date ? dmy(s.date) : ""].filter(Boolean).join(", ");
/** This day, or the next one on which the clinic is open. */
export const openOn = (d: string, closed: string[]): string => { let x = d; for (let k = 0; k < 7 && closed.includes(weekday(x)); k++) x = addDays(x, 1); return x; };
/** The visit of today that this person is here for, and the one that still waits at the desk. */
export function useHere(patient: number) {
  const v = useGet("day", { date: useNow().date }).data?.visits.filter((x) => x.patient === patient) ?? [];
  return { here: v.find((x) => x.status === "inroom") ?? v.find((x) => x.status === "arrived"), desk: v.find((x) => x.status === "done" && !x.away) };
}
const wished = (w: string): string => { const m = /(\d\d)-(\d\d)-(\d{4})/.exec(w); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };

export function Visit({ id }: { id: number }) {
  const app = useApp(), { can, me } = app, now = useNow(), q = useGet("visit", { id }), a = q.data, [moving, setMoving] = useState(false), [moved, setMoved] = useState(""), [date, setDate] = useState<string | null>(null), wish = wished(a?.wants ?? ""), [busy, run] = useSend();
  const on = date ?? (wish >= now.date ? wish : a && a.date > now.date ? a.date : now.date), slots = useGet(moving && a ? "slots" : null, { date: on, service: a?.service, patient: a?.patient, ignore: id }), free = useMemo(() => slots.data ?? [], [slots.data]);
  if (!a) return <Wait q={q}>{null}</Wait>;
  const early = ["booked", "confirmed"].includes(a.status), here = a.status === "arrived", room = a.status === "inroom", done = a.status === "done", off = ["cancelled", "noshow"].includes(a.status), book = can("book"), live = book && (early || here), past = a.date < now.date, staff = me.role === "staff";
  const r = a.record as Record<string, string | number | null> | null, writer = r?.["by"] !== me.id ? a.team.find((t) => t.id === r?.["by"])?.name ?? "" : "", saved = staff && a.ready, prep = (room && !a.ready) || (!past && (here || early)) ? a.prep.filter((u) => (a.used.find((x) => x.name === u.name)?.qty ?? 0) < u.qty) : [];
  // Reception does not read why someone refused, only that it happened. That person still stands at the desk.
  const atDesk = can("desk") && !a.away && (done || (a.today && a.status === "cancelled" && a.refused));
  const move = (say: string): Step => ({ say, go: () => setMoving(true) }), confirm: Step = { say: "They confirmed", go: () => app.do("visit.confirm", { id }) }, noshow = async () => { if (await app.do("visit.close", { id, as: "noshow" })) app.close(); }, pay: Step = { say: a.due > 0 ? "Take the payment" : "Open the bill", go: { kind: "bill", id: a.invoice ?? "" } };
  const next: Step | null = a.next && !saved ? { say: a.next.word, off: Boolean(a.hold) && !a.next.ask, go: a.next.ask ? () => step(app, a) : async () => { const starts = here; if (await app.do(starts ? "visit.start" : "visit.arrive", { id }) && !(starts && a.writes)) app.close(); } } : null;
  // Nobody has asked a new patient about allergies: that comes before the visit starts or ends.
  const ask: Step | null = a.firstVisit && !a.asked && a.writes && (here || room) ? { say: "Any allergy?", go: { kind: "asked", patient: a.patient } } : null, again: Step = { say: "Book a new time", go: { kind: "book", who: a.patient, service: a.service, doctor: a.doctor } };
  const main: Step | null = atDesk ? { say: "At the desk", go: { kind: "desk", appt: id } } : ask && !past ? ask
    : past && early && book ? { say: "Did not come", go: noshow } : live && (a.wants || past) ? move("Move to another time") : next ? next : a.status === "booked" && book ? confirm
    : off && book ? again : a.invoice && a.due > 0 && can("money") ? pay : null;
  const list: [unknown, Step][] = [
    ...(next ? [[true, next] as [unknown, Step]] : []),
    ...(ask ? [[true, ask] as [unknown, Step]] : []),
    [a.writes && me.doctors.some((d) => d.id === me.id) && (room || (done && a.today)), { say: "Prescribe", icon: "pen", go: { kind: "rx", patient: a.patient } }],
    [saved, { say: a.next?.word ?? "", go: () => step(app, a) }],
    [early && a.today && can("desk") && a.lateMins >= me.settings.lateCall, { say: "Running late", go: { kind: "late", appt: id } }],
    [live, move("Move")], [a.invoice && can("money"), pay],
    [can("patients"), { say: "Open patient", go: { kind: "person", id: a.patient } }],
    [atDesk && off && book, again],
    [a.status === "booked" && book && !a.late, confirm],
    [a.writes && (room || done), { say: a.plan ? "Change the plan" : "Plan the next visit", go: { kind: "next", appt: id } }],
    [a.writes && !past && a.treatment && (here || (room && !a.logged)), { say: "They do not agree", go: { kind: "refuse", appt: id } }],
  ];
  const side = list.filter(([yes, s]) => yes && s.say !== main?.say && !(s.say === "Move" && main?.say === "Move to another time")).map(([, s]) => s), cancel = live || (done && a.pack && can("owner"));
  const facts = [
    saved ? `Saved. ${a.short} can finish now.` : a.ready && a.next && `${writer ? `${first(writer)} has written the session. ` : "The session is written. "}Ready for you to finish.`,
    a.firstVisit && (early || here || room) && `First visit.${early ? "" : a.asked ? (a.allergies.length ? "" : " No allergies.") : " Nobody has asked about allergies yet."}`,
    early && (a.lateMins >= me.settings.lateCall ? `${plural(a.lateMins, "minute")} late.${a.coming ? ` They said: ${a.coming}.` : ""}` : a.coming && `${a.coming}.`),
    a.expected !== null && !(early && a.late) && !(here && a.mine) && (here ? a.expected > now.min + 1 : a.expected > a.start + 4) && `${a.short} is free at about ${clock(a.expected)}.`,
    a.wants && `Asks for ${a.wants.charAt(0).toLowerCase() === "a" ? a.wants.toLowerCase() : a.wants}.`,
    prep.length > 0 && `Get ready: ${prep.map((u) => `${u.qty} ${u.name}`).join(", ")}.`,
    a.plan && `Planned: ${planned(a.plan)}.`,
  ].filter((x): x is string => Boolean(x));
  return (
    <>
      <motion.div className={`tone-${a.tone}`} initial={{ scale: 0.4, rotate: -14 }} animate={{ scale: 1, rotate: 0 }}><Face name={a.name} big tone={a.tone} /></motion.div>
      <h2>{a.name}</h2><p>{a.what} with {a.short}<br />{dmy(a.date)}, {clock(a.start)} to {clock(a.start + a.mins)}, {a.roomName.toLowerCase()}{a.mobile && <><br />{a.mobile}</>}</p>
      <Path status={a.status} />{off && <p className="warn">{a.status === "noshow" ? "Did not come" : STATUS[a.status]}{a.why ? `: ${a.why}` : ""}</p>}
      <Allergy of={a.allergies} /><Careful of={(room && !a.ready) || (!past && (here || early)) ? a.prep : []} />
      {facts.length > 0 && <ul className="brief" data-part="What to know">{facts.map((f) => <li key={f}>{f}</li>)}</ul>}
      {a.pack && <Ring k={a.pack} />}
      {moved ? <div className="stack"><Lead>Moved to {moved}</Lead>{a.mobile && <Open quiet={false} to={{ kind: "link", patient: a.patient, name: a.name, mobile: a.mobile, visit: id, back: { kind: "visit", id } }}>Send the new time</Open>}<button className="btn ghost" onClick={() => app.close()}>Close</button></div>
        : moving ? <div className="stack"><Lead>Choose another time</Lead><Days value={on} set={setDate} ahead={8} />
          {!slots.data && <Wait q={slots}>{null}</Wait>}{free.map((d) => { const half = d.times.filter((t) => t % 30 === 0); return <div className="stack" key={d.id}><h4>{d.short}</h4><div className="chips">{(half.length ? half : d.times).map((t) => <button key={t} disabled={busy} aria-label={`${clock(t)} with ${d.short}`} onClick={() => run(async () => { if (await app.do("visit.move", { id, date: on, start: t, doctor: d.id })) { setMoving(false); setMoved(`${dmy(on)}, ${clock(t)}`); } })}>{clock(t)}</button>)}</div>{d.times.length === 0 && <Empty>Nothing is free that day.</Empty>}</div>; })}
          <button className="btn ghost" onClick={() => setMoving(false)}>Keep the time</button></div>
        : <div className="stack">
          {!a.next && here && (past || staff || !a.hold) && <Empty>{past ? "This visit was not started that day. Move it, or cancel it." : staff && a.treatment ? `${a.short} explains the treatment and the patient signs first.` : `${a.short} starts this visit.`}</Empty>}{!a.next && room && <Empty>{a.short} finishes this visit.</Empty>}
          {a.hold && <Empty>{a.hold}.</Empty>}
          <Steps main={main} side={side} say={side.length > 2 || done ? "More for this visit" : early && a.late && !past ? "Did not come, or cancel" : "Cancel this visit"} more={cancel ? <>
            {early && a.late && !past && <button className="btn ghost" disabled={busy} onClick={() => run(noshow)}>Did not come</button>}
            {live && <Because ask="Cancel the visit" go="Cancel it" send={(why) => app.do("visit.close", { id, as: "cancelled", why })} />}
            {done && <Because ask="Give the session back" go="Give it back" send={(why) => app.do("session.reverse", { id, why })} />}</> : null} />
          <Colleague appt={id} patient={a.patient} about={`${a.name}, ${a.what}`} back={{ kind: "visit", id }} />
        </div>}
      {r && <div className="facts" data-part="Session"><h3>Session record</h3><dl>{([["Area", r["area"]], ["Done by", r["operatorName"]], ["Energy", r["energy"]], ["Pulse", r["pulse"]], ["Passes", r["passes"]], ["Shots", r["shots"]], ["Skin", r["skin"]], ["What happened", r["adverse"]], ["Note", r["note"]], ["Next session", r["next"] ? dmy(String(r["next"])) : ""]] as const).filter((x) => x[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>}
      {a.note && a.note !== r?.["note"] && <p>{a.note}{a.by ? <span className="hush"> {a.by}</span> : null}</p>}
      {a.used.length > 0 && <Empty>Used: {a.used.map((u) => `${u.qty} × ${u.name}`).join(", ")}</Empty>}
    </>
  );
}

const WHEN = [["today", "Today"], ["7", "In 1 week"], ["14", "In 2 weeks"], ["month", "In a month"], ["own", "Own date"], ["none", "No date"]] as const;
/** What the doctor wants next: which treatment, how many sessions, and when. Reception books it. */
export function Next({ appt }: { appt: number }) {
  const app = useApp(), { me } = app, now = useNow().date, q = useGet("visit", { id: appt }), a = q.data, [sv, setSv] = useState<number | null>(null), [n, setN] = useState<number | null>(null), [w, setW] = useState<(typeof WHEN)[number][0] | null>(null), [own, setOwn] = useState<string | null>(null), [tries, setTries] = useState(0), [busy, run] = useSend();
  if (!a) return <Wait q={q}>{null}</Wait>;
  if (!a.writes || !["arrived", "inroom", "done"].includes(a.status)) return <><h2>The next visit</h2><Empty>{a.writes ? "Plan it once the patient is here." : `Only ${a.short} can plan the next visit.`}</Empty></>;
  const p = a.plan, tenant = me.doctors.find((d) => d.id === a.doctor)?.tenant ?? false, docs = me.doctors.filter((d) => d.tenant === tenant), offered = me.services.filter((s) => s.active && docs.some((d) => d.does.includes(s.id)));
  const service = sv ?? p?.service ?? null, sessions = n ?? p?.sessions ?? 1, when = w ?? (p ? (p.today ? "today" : p.date ? "own" : "none") : "14"), day = own ?? p?.date ?? "", what = offered.find((s) => s.id === service), by = docs.filter((d) => service !== null && d.does.includes(service));
  const date = when === "own" ? day : when === "month" ? openOn(addMonth(now), me.settings.closed) : when === "7" || when === "14" ? openOn(addDays(now, Number(when)), me.settings.closed) : "";
  const bad = !what ? "what" : when === "own" && !day ? "Choose the day." : when === "own" && day < now ? "Choose a day that is still to come." : "";
  return (
    <Form title={`What is next for ${first(a.name)}?`} busy={busy} go="Save" extra={<button type="button" className="btn ghost" disabled={busy} onClick={() => run(async () => { if (!p || await app.do("plan.drop", { id: p.id })) app.close(); })}>No next visit</button>}
      send={() => { setTries(tries + 1); if (!bad) return run(async () => { if (await app.do("plan.set", { appt, service, sessions, today: when === "today", date: date || null })) app.close(); }); }}>
      <Need n={tries} bad={bad === "what" ? "Choose the treatment." : ""}><h3>Treatment</h3><Chips from={offered.map((s) => [s.id, s.name] as const)} value={service} set={setSv} label="Treatment" />{what && !by.some((d) => d.id === a.doctor) && <Empty>With {by.map((d) => d.short).join(" or ")}.</Empty>}</Need>
      <div className="stack"><h3>Sessions</h3><div className="qty" role="group" aria-label="Sessions"><button type="button" aria-label="One session less" disabled={sessions < 2} onClick={() => setN(sessions - 1)}>−</button><output aria-live="polite">{sessions}</output><button type="button" aria-label="One session more" disabled={sessions > 49} onClick={() => setN(sessions + 1)}>+</button></div></div>
      <Need n={tries} bad={bad === "what" ? "" : bad}><h3>When</h3><Chips from={WHEN} value={when} set={setW} label="When" />{when === "own" && <Field label="Day" type="date" value={day} set={setOwn} />}</Need>
      <p className="hush">{when === "today" ? `Reception books it for today.${what?.treatment ? " The patient signs before it starts." : ""}` : date ? `Reception books it for about ${weekday(date)}, ${dmy(date)}.` : when === "own" ? "Reception books it." : "Reception books it and agrees on a day with the patient."}</p>
    </Form>
  );
}
/** The questions of a first visit. No allergy is an answer too, so it is written down. */
export function Asked({ patient, after }: { patient: number; after?: () => void }) {
  const app = useApp(), q = useGet("patient", { id: patient }), p = q.data, { here } = useHere(patient), [on, setOn] = useState<string[] | null>(null), [no, setNone] = useState<boolean | null>(null), [own, setOwn] = useState(""), [told, setTold] = useState<string | null>(null), [tries, setTries] = useState(0), [busy, run] = useSend();
  if (!p) return <Wait q={q}>{null}</Wait>;
  const same = (x: string, y: string) => x.toLowerCase() === y.toLowerCase(), words = [...(p.allergens ?? []), ...p.allergies].filter((x, i, l) => l.findIndex((y) => same(x, y)) === i), picked = on ?? words.filter((x) => p.allergies.some((y) => same(x, y)));
  // Someone who said no last time does not have to say it again.
  const none = no ?? Boolean(p.asked && !p.allergies.length);
  const typed = own.split(",").map((x) => x.trim()).filter(Boolean).map((x) => words.find((y) => same(x, y)) ?? x), all = none ? [] : [...new Set([...picked, ...typed])], bad = none || all.length ? "" : "Choose what the patient reacts to, or No allergies.";
  if (!p.writes) return <><h2>Any allergy?</h2><Empty>Only the patient's doctor writes this down.</Empty></>;
  return (
    <Form title={`Questions for ${first(p.name)}`} busy={busy} go="Save" send={() => { setTries(tries + 1); if (!bad) return run(async () => { if (await app.do("patient.asked", { id: patient, allergies: all, history: told ?? p.history ?? "" })) { if (after) after(); else app.open(here ? { kind: "visit", id: here.id } : { kind: "person", id: patient }); } }); }}
      extra={after && <button type="button" className="btn ghost" onClick={after}>Back</button>}>
      <Need n={tries} bad={bad}><h3>Any allergy?</h3><Chips from={[["", "No allergies"] as const, ...words.map((x) => [x, x] as const)]} value={none ? [""] : picked} label="Any allergy?" set={(x) => { if (!x) { setNone(!none); setOn([]); setOwn(""); } else { setNone(false); setOn(picked.includes(x) ? picked.filter((y) => y !== x) : [...picked, x]); } }} />
        <Field label="Something else" value={own} set={(v) => { setOwn(v); if (v.trim()) setNone(false); }} hint="With commas between" /></Need>
      <Area label="Anything we should know?" rows={3} value={told ?? p.history ?? ""} set={setTold} hint="Past illness, medicines, pregnancy, earlier skin treatments. Reception cannot read this." />
    </Form>
  );
}
/** The patient does not agree to the treatment. */
export function Refuse({ appt }: { appt: number }) {
  const app = useApp(), q = useGet("visit", { id: appt }), a = q.data, [why, setWhy] = useState(""), [tries, setTries] = useState(0), [busy, run] = useSend();
  if (!a) return <Wait q={q}>{null}</Wait>;
  if (!a.writes || !a.treatment || !(a.status === "arrived" || (a.status === "inroom" && !a.logged))) return <><h2>They do not agree</h2><Empty>{a.writes ? "This is for someone whose treatment has not begun." : `Only ${a.short} can write this down.`}</Empty></>;
  return (
    <Form title="They do not agree" busy={busy} go="Save" extra={<button type="button" className="btn ghost" onClick={() => app.open({ kind: "visit", id: appt })}>Back</button>} send={() => { setTries(tries + 1); if (why.trim().length > 2) return run(async () => { if (await app.do("consent.refuse", { appt, why })) app.close(); }); }}>
      <p>{a.name} does not have {a.what} today. Nothing is billed, and reception is told.</p>
      <Need n={tries} bad={why.trim().length > 2 ? "" : "Write the reason in a few words."}><Field label="Why, in a few words" value={why} set={setWhy} hint="Only the doctors and the owner read this." /></Need>
    </Form>
  );
}
/** The tenant doctor sends a patient to the clinic. */
export function SendOver({ patient }: { patient: number }) {
  const app = useApp(), q = useGet("patient", { id: patient }), p = q.data, [say, setSay] = useState(""), [agreed, setAgreed] = useState(false), [tries, setTries] = useState(0), [busy, run] = useSend();
  if (!p) return <Wait q={q}>{null}</Wait>;
  const what = say.trim().length > 1;
  return (
    <Form title={`Send ${first(p.name)} to the clinic`} busy={busy} go="Send" send={() => { setTries(tries + 1); if (what && agreed) return run(async () => { if (await app.do("referral.send", { patient, say, agreed })) app.open({ kind: "person", id: patient }); }); }}>
      <p className="hush">Reception calls {p.name} and books a visit. Your notes stay with you.</p>
      <Need n={tries} bad={what ? "" : "Write what it is for."}><Field label="What for" value={say} set={setSay} placeholder="For example laser for facial hair" hint="Reception reads this. Leave out the diagnosis." /></Need>
      <Need n={tries} bad={!what || agreed ? "" : "Ask the patient first."}><Tick on={agreed} set={setAgreed}>The patient agrees that the clinic gets the name, the number and this line</Tick></Need>
    </Form>
  );
}
