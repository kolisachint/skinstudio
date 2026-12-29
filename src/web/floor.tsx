import { LayoutGroup, motion, type PanInfo } from "motion/react";
import { type ReactNode, useRef, useState } from "react";
import type { Card } from "../core/diary";
import { initials, plural } from "../core/kit";
import { type App, useApp, useGet, useNow, useOnce, useSend } from "./client";
import { Count, Empty, fine, first, springy, useNarrow, Wait } from "./bits";
import { Icon, type IconName } from "./icons";
import { arriving, asksSay, asksShort, atDesk, deskLine, lateBy, owes, printed, seenAt, span, unfinishedFor, waitsFor } from "./steps";

// Today: the clinic as a live floor. People are tokens, and every change is a movement you can follow.

/** One tap: does the next step, or opens the short form that step needs. A doctor who starts a visit sees at once what to know about the patient. */
export function step(app: App, a: Card): void {
  const n = a.next;
  if (!n) { app.open({ kind: "visit", id: a.id }); return; }
  if (n.ask === "consent") app.open({ kind: "consent", patient: a.patient, what: "treatment", service: a.service, back: { kind: "visit", id: a.id } });
  else if (n.ask === "finish") app.open({ kind: "finish", id: a.id });
  else if (n.ask === "session") app.open({ kind: "session", id: a.id });
  else if (a.status === "arrived") void app.do("visit.start", { id: a.id }).then((r) => { if (r && app.can("clinical")) app.open({ kind: "visit", id: a.id }); });
  else void app.do("visit.arrive", { id: a.id });
}
type Zone = "door" | "wait" | "desk" | "home" | `room-${number}`;
const under = (i: PanInfo, what: string) => document.elementsFromPoint(i.point.x - window.scrollX, i.point.y - window.scrollY).map((e) => e.closest<HTMLElement>(`[${what}]`)).find(Boolean);
export { under };

export function Token({ a, sub, onOpen, onDrop, tiny = false }: { a: Card; sub: string; onOpen: () => void; onDrop?: (z: Zone) => void; tiny?: boolean }) {
  const moved = useRef(false), clear = (keep?: Element | null) => document.querySelectorAll(".over").forEach((e) => e !== keep && e.classList.remove("over"));
  return (
    <motion.button layout layoutId={`t-${a.id}`} className={`token tone-${a.tone} ${tiny ? "tiny" : ""}`} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} drag={fine && Boolean(onDrop)} dragSnapToOrigin dragMomentum={false} whileDrag={{ scale: 1.1, zIndex: 50 }}
      onDrag={(_, i) => { moved.current = true; const hit = under(i, "data-zone"); clear(hit); hit?.classList.add("over"); }}
      onDragEnd={(_, i) => { const z = under(i, "data-zone")?.dataset["zone"]; clear(); if (z) onDrop?.(z as Zone); setTimeout(() => { moved.current = false; }, 60); }}
      onClick={() => { if (!moved.current) onOpen(); }} aria-label={tiny ? a.name : undefined}>
      <span className="face">{initials(a.name)}{a.flag && !tiny && <i className="flag" title="Has an allergy" />}{a.wants && !tiny && <i className="wish" title="Wants another time"><Icon n="clock" size={16} /></i>}</span>
      {!tiny && <span className="who"><b>{a.name}</b><span>{sub}{a.wants && <span className="sr">, wants another time</span>}</span></span>}
    </motion.button>
  );
}
/** At the desk: one short word about what comes next. Only someone who owes nothing needs a closer look. */
function DeskToken({ a, due, waits, ...rest }: { a: Card; due: number; waits: string | undefined; onOpen: () => void; onDrop: (z: Zone) => void }) {
  const d = useGet(due > 0 ? null : "desk", { appt: a.id }).data;
  return <Token a={a} sub={deskLine({ due, refused: a.refused, rx: d?.rx.filter((x) => !printed.has(x.id)).length ?? 0, waits, plan: a.plan !== null })} {...rest} />;
}
/** The newest request from the website. It is the first thing that reception sees. */
type Home = ReturnType<typeof useGet<"home">>["data"];
function Asking({ h }: { h: Home }) {
  const { can, open, go } = useApp(), r = h?.request, narrow = useNarrow();
  if (!h || !r || !can("desk")) return null;
  return <section className="asking" data-part="Website request" aria-label="Request from the website"><p><b>{r.name} asks for {r.what}</b><span>{r.wish}</span></p>
    {h.requests > 1 && <button className="btn small ghost" aria-label={`All ${h.requests} requests`} onClick={() => go("more/leads")}>{narrow ? `All ${h.requests}` : "All requests"}</button>}<button className="btn small" aria-label={`Confirm the request of ${r.name}`} onClick={() => open({ kind: "confirm", lead: r.id })}>Confirm</button></section>;
}
/** Small things that wait for this person. Each one opens the place where it is done. */
interface Do { key: string; icon: IconName; say: string; go: () => void; hot: boolean }
function useToDo(h: Home): Do[] {
  const { go, can, open } = useApp(), date = useNow().date, left = unfinishedFor(useGet(can("book") ? "unfinished" : null).data ?? [], can("desk") || !can("session"), can("desk")).length, mine = useGet(h?.ready ? "day" : null, { date }).data?.visits.find((a) => a.ready && a.mine);
  if (!h) return [];
  // A request from the website stands above the floor already, so only several of them are a thing to do.
  const web = h.requests, leads = Math.max(0, h.leads - web), away = h.blocked, list: [string, boolean, IconName, string, () => void, boolean?][] = [
    ["asks", h.asks + h.answered > 0, "people", `${h.urgent > 0 ? "Urgent: " : ""}${asksSay(h.asks, h.answered)}`, () => open({ kind: "asks" }), h.urgent > 0],
    ["ready", h.ready > 0, "check", `${plural(h.ready, "visit")} ready for you`, () => open(mine ? { kind: "visit", id: mine.id } : { kind: "unfinished" })],
    ["web", web > 1, "people", plural(web, "website request"), () => go("more/leads")],
    ["blocked", away !== null, "diary", away?.n === 1 ? "1 visit needs a new time" : `${away?.n} visits need a new time`, () => away && open({ kind: "tomove", doctor: away.doctor })],
    ["left", left > 0, "alert", `${plural(left, "visit")} not finished`, () => open({ kind: "unfinished" })],
    ["calls", h.calls > 0, "calls", plural(h.calls, "call") + " to make", () => go("more/calls")],
    ["confirm", h.unconfirmed > 0, "diary", `${plural(h.unconfirmed, "visit")} to confirm`, () => go(`time/${h.next}`)],
    ["leads", leads > 0, "people", plural(leads, "enquiry", "enquiries"), () => go("more/leads")],
    ["ending", h.ending > 0, "alert", `${plural(h.ending, "package")} ending`, () => go("more/packages")],
    ["stock", h.alerts > 0, "stock", plural(h.alerts, "stock alert"), () => go("stock")],
    ["setup", h.setup.length > 0, "alert", `${h.setup.length} to set up`, () => go("more/settings")],
  ];
  return list.filter((x) => x[1]).map(([key, , icon, say, f, hot = false]) => ({ key, icon, say, go: f, hot }));
}
/** The owner reads on Today what the requests are about, not only how many there are. */
const blocks = (app: App, h: Home): boolean => app.me.role === "owner" && (h?.waiting.length ?? 0) > 0;
function WaitList({ h }: { h: Home }) {
  const app = useApp(), { open } = app, narrow = useNarrow();
  if (!h || !blocks(app, h)) return null;
  const list = h.waiting.slice(0, narrow ? 2 : 4), all = h.asks + h.answered, see = (at?: number) => open({ kind: "asks", ...(at ? { at } : {}) });
  return <section className="waitlist" data-part="Waiting for you" aria-label="Waiting for you"><h2>Waiting for you</h2>
    <div className="rows">{list.map((a) => <button key={a.id} className="row" onClick={() => see(a.id)}><span className="say"><b>{a.urgent && <em>Urgent. </em>}{a.title}</b></span><Icon n="next" size={20} /></button>)}</div>
    {all > list.length && <button className="link" aria-label={`All ${all} requests`} onClick={() => see()}>All {all}</button>}</section>;
}
/** One quiet row above the floor: a new walk-in, and how much else waits. A phone has room for one thing more, and questions come first. */
function Nudges({ h }: { h: Home }) {
  const app = useApp(), { can, open } = app, narrow = useNarrow(), block = blocks(app, h), list = useToDo(h).filter((x) => !(block && x.key === "asks")), show = list.length > 4 ? 3 : list.length, rest = list.length - show, ask = list.find((x) => x.key === "asks"), must = list.some((x) => x.key === "left" || x.key === "blocked"), one = list.length === 1 && (list[0]?.say.length ?? 99) < 21 ? list[0] : undefined, todo = () => open({ kind: "todo" });
  if (!list.length && !can("book")) return null;
  const nudge = (icon: IconName, say: ReactNode, go: () => void, hot = false, key = "all") => <button key={key} className={`nudge ${hot ? "hot" : ""}`} onClick={go}><Icon n={icon} size={20} />{say}</button>;
  return <div className="nudges" data-part="To do">
    {can("book") && <button className={`nudge ${h?.request ? "" : "add"}`} onClick={() => open({ kind: "book", walkin: true })}><Icon n="plus" size={20} />Walk-in</button>}
    {!narrow ? <>{list.slice(0, show).map((x) => nudge(x.icon, x.say, x.go, x.hot, x.key))}{rest > 0 && nudge("check", `${rest} more to do`, todo)}</>
      : ask && h && (ask.hot || !must) ? nudge(ask.hot ? "alert" : "people", <span>{ask.hot && <span className="sr">Urgent: </span>}{asksShort(h.asks, h.answered)}</span>, list.length > 1 ? todo : ask.go, ask.hot)
      : one ? nudge(one.icon, one.say, one.go) : list.length ? nudge("check", `${plural(list.length, "thing")} to do`, todo) : isDoctor(app) && nudge("clock", "Running late?", todo)}</div>;
}
/** Everything that waits, the questions first and by their titles. A doctor also says here how late they are. */
export function ToDo() {
  const app = useApp(), h = useGet("home").data, all = useToDo(h), told = h?.waiting ?? [], more = h ? h.asks + h.answered - told.length : 0, list = all.filter((x) => x.key !== "asks" || !told.length);
  const row = (key: string, icon: IconName, say: string, go: () => void, hot: boolean) => <button key={key} className={`row ${hot ? "hot" : ""}`} onClick={go}><Icon n={icon} size={22} /><span className="say"><b>{say}</b></span><Icon n="next" size={20} /></button>, asks = () => app.open({ kind: "asks" });
  return <><h2>To do</h2>{all.length === 0 && <Empty>Nothing waits for you.</Empty>}<div className="rows">
    {told.map((a) => row(`a${a.id}`, "people", `${a.urgent ? "Urgent: " : ""}${a.title}`, asks, a.urgent))}{told.length > 0 && more > 0 && row("more", "people", h?.asks === told.length ? asksSay(0, more) : `All ${told.length + more} questions and answers`, asks, false)}
    {list.map((x) => row(x.key, x.icon, x.say, x.go, x.hot))}</div>{isDoctor(app) && <><h3>Are you on time?</h3><Running inside /></>}</>;
}
const isDoctor = (app: App): boolean => app.can("clinical") && app.me.doctors.some((d) => d.id === app.me.id);
/** A doctor says how late they are. Reception and everyone who waits then see later times. */
export function Running({ inside = false }: { inside?: boolean }) {
  const app = useApp(), me = app.me.id, date = useNow().date, late = useGet("day", { date }).data?.late[me] ?? 0, [on, setOn] = useState(false), [busy, run] = useSend();
  if (!isDoctor(app)) return null;
  const say = (mins: number) => run(async () => { if (await app.do("doctor.late", { mins })) setOn(false); });
  return <span className={inside ? "chips" : "chips running"} role="group" aria-label="How late you are">{on ? <>{[10, 20, 30, 45].map((n) => <button type="button" key={n} disabled={busy} aria-pressed={late === n} onClick={() => say(n)}>{n} minutes</button>)}<button type="button" onClick={() => setOn(false)}>Close</button></>
    : <>{late > 0 && <button type="button" disabled={busy} onClick={() => say(0)}>On time again</button>}<button type="button" onClick={() => setOn(true)}>{late > 0 ? `You are ${span(late)} late` : "I am running late"}</button></>}</span>;
}
export function Floor() {
  const app = useApp(), { me, can, open } = app, now = useNow(), q = useGet("day", { date: now.date }), h = useGet("home"), t = q.data?.visits ?? [], money = can("money"), intro = useOnce("floor"), front = can("desk"), bills = useGet(front ? "money" : null, { date: now.date }).data?.open ?? [], call = me.settings.lateCall;
  const at = (...s: string[]) => t.filter((a) => s.includes(a.status)), booked = at("booked", "confirmed"), wait = at("arrived"), done = at("done"), desk = t.filter(atDesk), home = done.filter((a) => a.away), behind = me.doctors.filter((d) => q.data?.late[d.id]);
  const show = (a: Card) => () => open({ kind: "visit", id: a.id }), expect = (a: Card) => () => open(can("book") && lateBy(a, now.min, call) ? { kind: "late", appt: a.id } : { kind: "visit", id: a.id });
  const drop = (a: Card) => (z: Zone) => {
    if (z === "door" || (z === "wait" && a.status === "arrived") || (z === `room-${a.room}` && a.status === "inroom")) return;
    const early = a.status === "booked" || a.status === "confirmed";
    if (atDesk(a)) { if (z === "home") void app.do("visit.away", { id: a.id }); else if (z !== "desk") app.tell(`Move ${a.name} to Gone home when they leave.`, true); return; }
    if (z === "home") { app.tell(a.status === "inroom" ? `To finish ${a.name}, move the token to the desk.` : `${a.name} has not been seen yet. Tap the name to cancel or move the visit.`, true); return; }
    if (z === "wait" && early) { step(app, a); return; }
    if (z === "desk" && a.status === "inroom") { if (a.next) step(app, a); else app.tell(`Only ${a.short} can finish this visit.`, true); return; }
    if (z === `room-${a.room}` && a.status === "arrived") { if (a.next) step(app, a); else app.tell(a.hold ?? `${a.short} starts this visit.`, true); return; }
    if (z === `room-${a.room}` && early) { void app.do("visit.arrive", { id: a.id }).then((r) => { if (r) app.tell(`${a.name} is checked in. Start the visit when ready`); }); return; }
    app.tell(a.status === "inroom" ? `To finish ${a.name}, move the token to the desk.` : `${a.name} is booked for the ${a.roomName.toLowerCase()}.`, true);
  };
  return (
    <Wait q={q}><Asking h={h.data} /><WaitList h={h.data} /><Nudges h={h.data} /><LayoutGroup>
      <motion.div className="floor" initial={intro ? { opacity: 0, y: 24 } : false} animate={{ opacity: 1, y: 0 }}>
        <section className="zone door" data-part="Arriving" data-zone="door"><h2>Arriving <Count value={booked.length} /></h2><div className="lane">{booked.map((a) => <Token key={a.id} a={a} sub={arriving(a, now.min, call)} onOpen={expect(a)} onDrop={drop(a)} />)}{booked.length === 0 && <Empty>Nobody else is booked today</Empty>}</div></section>
        <section className="zone wait" data-part="Waiting" data-zone="wait"><h2>Waiting <Count value={wait.length} /></h2>{behind.map((d) => <p className="behind" key={d.id}>{d.id === me.id ? "You are" : `${d.short} is`} {span(q.data?.late[d.id] ?? 0)} late</p>)}<div className="lane">{wait.map((a) => <Token key={a.id} a={a} sub={seenAt(a, now.min)} onOpen={show(a)} onDrop={drop(a)} />)}{wait.length === 0 && <Empty>Nobody is waiting</Empty>}</div></section>
        <div className="rooms" data-part="Rooms">{me.rooms.map((r) => { const a = at("inroom").find((x) => x.room === r.id); return <Room key={r.id} room={r} a={a} busy={q.data?.busy.includes(r.id) ?? false} now={now.min} next={wait.find((x) => x.room === r.id)} token={a ? <Token key={a.id} a={a} sub={a.ready && a.mine ? "Ready for you" : a.what} onOpen={show(a)} onDrop={drop(a)} /> : null} />; })}</div>
        {front ? <section className="zone desk" data-part="Desk" data-zone="desk"><h2>Desk <Count value={desk.length} /></h2><div className="lane">{desk.map((a) => <DeskToken key={a.id} a={a} due={Math.max(a.due, desk.findLast((x) => x.patient === a.patient) === a ? owes(bills, a.patient, now.date) : 0)} waits={waitsFor(t, a)?.what} onOpen={() => open({ kind: "desk", appt: a.id })} onDrop={drop(a)} />)}{desk.length === 0 && <Empty>Nobody is at the desk</Empty>}</div></section>
          : <section className="zone desk" data-part="Desk" data-zone="desk"><h2>Desk <Count value={desk.length} /></h2><div className="lane">{desk.map((a) => <Token key={a.id} a={a} sub={a.what} onOpen={show(a)} />)}{desk.length === 0 && <Empty>{fine && can("clinical") ? "Drop a person here to finish the visit" : me.role === "tenant" ? "You bill your own patients" : "Reception takes the payment"}</Empty>}</div></section>}
        <section className="zone home" data-part="Gone home" {...(front ? { "data-zone": "home" } : {})}><h2>Gone home <Count value={home.length} /></h2><div className="pile">{home.map((a) => <Token key={a.id} a={a} sub="" tiny onOpen={show(a)} />)}</div>
          {money && h.data && <p className="sum"><Count value={h.data.collected} money /><span>collected today</span></p>}</section>
      </motion.div>
      <p className="tip">{fine ? "Drag a person to the next place, or tap to see more." : "Tap a person to see more."}<Running /><Key /></p>
    </LayoutGroup></Wait>
  );
}
export function Key() { const { me } = useApp(); return <span className="key">{me.doctors.map((x) => <span key={x.id}><i className={`tone-${x.tone}`} />{x.short}</span>)}</span>; }

function Room({ room, a, token, next, now, busy }: { room: { id: number; name: string; plan: string }; a: Card | undefined; token: ReactNode; next: Card | undefined; now: number; busy: boolean }) {
  const app = useApp(), narrow = useNarrow();
  // Someone who starts early or late still gets the full length of the treatment.
  const gone = a ? now - (a.began ?? a.start) : 0, rest = a ? a.mins - gone : 0, part = a ? Math.min(1, Math.max(0.04, gone / a.mins)) : 0;
  const says = next ? (next.hold ? `${first(next.name)} is next, when ${/ is with /.test(next.hold) ? next.short : "the room"} is free` : next.next ? null : `${first(next.name)} is next. ${next.short} starts it`) : null;
  return (
    <section className={`room ${a ? "live" : ""} ${a ? `tone-${a.tone}` : ""}`} data-zone={`room-${room.id}`} aria-label={room.name}>
      <Plan kind={room.plan} what={a?.what ?? ""} />
      <h2>{room.name}<span>{a ? (narrow && a.ready && a.mine ? "Ready for you" : rest <= 0 ? "Time is up" : `${rest} min left`) : busy ? "In use" : "Free"}</span></h2>
      <div className="seat">{token}</div>
      <div className="foot">
        <div className="fill"><motion.i initial={false} animate={{ scaleX: part }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} /></div>
        {a ? (a.next ? <motion.button whileTap={{ scale: 0.94 }} className="btn small" onClick={() => step(app, a)}>{a.next.word}</motion.button> : <p className="hold">{a.short} finishes this</p>) : next && says ? <p className="hold">{says}</p> : next ? <motion.button whileTap={{ scale: 0.94 }} className="btn small" onClick={() => step(app, next)}>{next.next?.ask === "consent" ? "Get consent" : `Start ${first(next.name)}`}</motion.button> : null}
      </div>
    </section>
  );
}
/** A plan of the room, seen from above. The equipment moves for a short while after a visit starts. */
function Plan({ kind, what }: { kind: string; what: string }) {
  const bed = <g className="bed"><rect x="120" y="62" width="150" height="66" rx="16" /><rect className="pillow" x="128" y="72" width="28" height="46" rx="10" /></g>;
  return (
    <svg className="plan" viewBox="0 0 400 190" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path className="doorway" d="M14 190v-44a44 44 0 0 1 44 44" />
      {kind === "desk" && <><rect className="desk-top" x="150" y="70" width="110" height="50" rx="10" /><circle className="chair" cx="205" cy="42" r="17" /><circle className="chair" cx="180" cy="150" r="17" /><circle className="chair" cx="232" cy="150" r="17" /><g className="talk"><circle cx="300" cy="60" r="7" /><circle cx="322" cy="60" r="7" /><circle cx="344" cy="60" r="7" /></g></>}
      {kind === "laser" && <>{bed}<rect className="unit" x="316" y="48" width="46" height="70" rx="10" /><path className="arm" d="M316 82H282" /><g className="beam"><rect x="268" y="56" width="5" height="78" rx="2" /></g></>}
      {kind === "care" && <>{bed}<circle className="unit" cx="332" cy="84" r="32" />
        {/hifu/i.test(what) && <g className="wave"><circle cx="332" cy="84" r="34" /><circle cx="332" cy="84" r="34" /><circle cx="332" cy="84" r="34" /></g>}
        {/hydra/i.test(what) && <g className="bubble">{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={308 + i * 12} cy={104 - (i % 2) * 10} r={4 + (i % 3) * 2} />)}</g>}
        {/prp/i.test(what) && <g className="spin"><path d="M332 60v48M308 84h48" /></g>}</>}
    </svg>
  );
}
export function Path({ status }: { status: string }) {
  const at = ({ booked: 0, confirmed: 0, arrived: 1, inroom: 2, done: 3 } as Record<string, number>)[status];
  if (at === undefined) return null;
  const words = [status === "confirmed" ? "Confirmed" : "Booked", "Waiting", "In room", "Done"];
  return <div className="path" role="img" aria-label={`Now: ${words[at]}`}><div className="rope"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: at / 3 }} transition={{ delay: 0.15, duration: 0.6 }} /></div>{words.map((w, i) => <span key={w} className={i <= at ? "on" : ""}><motion.i initial={{ scale: 0 }} animate={{ scale: i === at ? 1.5 : 1 }} transition={{ ...springy, delay: 0.1 + i * 0.1 }} />{w}</span>)}</div>;
}

