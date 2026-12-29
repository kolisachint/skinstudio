import { LayoutGroup, motion, type PanInfo } from "motion/react";
import { type ReactNode, useRef } from "react";
import type { Card } from "../core/diary";
import { clock, initials, inr, plural } from "../core/kit";
import { type App, useApp, useGet, useNow, useOnce } from "./client";
import { Count, Empty, fine, first, springy, useNarrow, Wait } from "./bits";
import { Icon, type IconName } from "./icons";

// Today: the clinic as a live floor. People are tokens, and every change is a movement you can follow.

/** One tap: does the next step, or opens the short form that step needs. */
export function step(app: App, a: Card): void {
  const n = a.next;
  if (!n) { app.open({ kind: "visit", id: a.id }); return; }
  if (n.ask === "consent") app.open({ kind: "consent", patient: a.patient, what: "treatment", service: a.service, back: { kind: "visit", id: a.id } });
  else if (n.ask === "finish") app.open({ kind: "finish", id: a.id });
  else if (n.ask === "session") app.open({ kind: "session", id: a.id });
  else void app.do(a.status === "arrived" ? "visit.start" : "visit.arrive", { id: a.id });
}
type Zone = "door" | "wait" | "desk" | `room-${number}`;
const under = (i: PanInfo, what: string) => document.elementsFromPoint(i.point.x - window.scrollX, i.point.y - window.scrollY).map((e) => e.closest<HTMLElement>(`[${what}]`)).find(Boolean);
export { under };

export function Token({ a, sub, onOpen, onDrop, tiny = false }: { a: Card; sub: string; onOpen: () => void; onDrop?: (z: Zone) => void; tiny?: boolean }) {
  const moved = useRef(false), clear = (keep?: Element | null) => document.querySelectorAll(".over").forEach((e) => e !== keep && e.classList.remove("over"));
  return (
    <motion.button layout layoutId={`t-${a.id}`} className={`token tone-${a.tone} ${tiny ? "tiny" : ""}`} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} drag={fine && Boolean(onDrop)} dragSnapToOrigin dragMomentum={false} whileDrag={{ scale: 1.1, zIndex: 50 }}
      onDrag={(_, i) => { moved.current = true; const hit = under(i, "data-zone"); clear(hit); hit?.classList.add("over"); }}
      onDragEnd={(_, i) => { const z = under(i, "data-zone")?.dataset["zone"]; clear(); if (z) onDrop?.(z as Zone); setTimeout(() => { moved.current = false; }, 60); }}
      onClick={() => { if (!moved.current) onOpen(); }} aria-label={tiny ? a.name : undefined}>
      <span className="face">{initials(a.name)}{a.flag && !tiny && <i className="flag" title="Has an allergy" />}</span>
      {!tiny && <span className="who"><b>{a.name}</b><span>{sub}</span></span>}
    </motion.button>
  );
}
/** Small things that wait for this person. Each one opens the place where it is done. */
function useToDo(): { icon: IconName; say: string; go: () => void }[] {
  const { go } = useApp(), { data: h } = useGet("home");
  if (!h) return [];
  const list: [boolean, IconName, string, () => void][] = [
    [h.unconfirmed > 0, "diary", `${plural(h.unconfirmed, "visit")} to confirm`, () => go(`time/${h.next}`)],
    [h.calls > 0, "calls", plural(h.calls, "call") + " to make", () => go("more/calls")],
    [h.leads > 0, "people", plural(h.leads, "enquiry", "enquiries"), () => go("more/leads")],
    [h.ending > 0, "alert", `${plural(h.ending, "package")} ending`, () => go("more/packages")],
    [h.alerts > 0, "stock", plural(h.alerts, "stock alert"), () => go("stock")],
    [h.setup.length > 0, "alert", `${h.setup.length} to set up`, () => go("more/settings")],
  ];
  return list.filter((x) => x[0]).map(([, icon, say, f]) => ({ icon, say, go: f }));
}
/** One quiet row above the floor: a new walk-in, and how much else waits. */
function Nudges() {
  const { can, open } = useApp(), list = useToDo(), show = useNarrow() ? (list.length === 1 ? 1 : 0) : list.length > 4 ? 3 : list.length, rest = list.length - show;
  if (!list.length && !can("book")) return null;
  return <div className="nudges" data-part="To do">
    {can("book") && <button className="nudge add" onClick={() => open({ kind: "book", walkin: true })}><Icon n="plus" size={20} />Walk-in</button>}
    {list.slice(0, show).map((x) => <button key={x.say} className="nudge" onClick={x.go}><Icon n={x.icon} size={20} />{x.say}</button>)}
    {rest > 0 && <button className="nudge" onClick={() => open({ kind: "todo" })}><Icon n="check" size={20} />{show ? `${rest} more to do` : `${plural(rest, "thing")} to do`}</button>}</div>;
}
export function ToDo() {
  const list = useToDo();
  return <><h2>To do</h2>{list.length === 0 && <Empty>Nothing waits for you.</Empty>}<div className="rows">{list.map((x) => <button key={x.say} className="row" onClick={x.go}><Icon n={x.icon} size={22} /><span className="say"><b>{x.say}</b></span><Icon n="next" size={20} /></button>)}</div></>;
}
export function Floor() {
  const app = useApp(), { me, can, open } = app, now = useNow(), q = useGet("day", { date: now.date }), h = useGet("home"), t = q.data?.visits ?? [], money = can("money"), intro = useOnce("floor");
  const at = (...s: string[]) => t.filter((a) => s.includes(a.status)), booked = at("booked", "confirmed"), wait = at("arrived"), done = at("done"), desk = done.filter((a) => a.due > 0), home = done.filter((a) => a.due <= 0);
  const show = (a: Card) => () => open({ kind: "visit", id: a.id });
  const drop = (a: Card) => (z: Zone) => {
    if (z === "door" || (z === "wait" && a.status === "arrived") || (z === `room-${a.room}` && a.status === "inroom")) return;
    const early = a.status === "booked" || a.status === "confirmed";
    if (z === "wait" && early) { step(app, a); return; }
    if (z === "desk" && a.status === "inroom") { if (a.next) step(app, a); else app.tell(`Only ${a.short} can finish this visit.`, true); return; }
    if (z === `room-${a.room}` && a.status === "arrived") { if (a.next) step(app, a); else app.tell(a.hold ?? `${a.short} starts this visit.`, true); return; }
    if (z === `room-${a.room}` && early) { void app.do("visit.arrive", { id: a.id }).then((r) => { if (r) app.tell(`${a.name} is checked in. Start the visit when ready`); }); return; }
    app.tell(a.status === "inroom" ? `To finish ${a.name}, move the token to the desk.` : `${a.name} is booked for the ${a.roomName.toLowerCase()}.`, true);
  };
  return (
    <Wait q={q}><Nudges /><LayoutGroup>
      <motion.div className="floor" initial={intro ? { opacity: 0, y: 24 } : false} animate={{ opacity: 1, y: 0 }}>
        <section className="zone door" data-part="Arriving" data-zone="door"><h2>Arriving <Count value={booked.length} /></h2><div className="lane">{booked.map((a) => <Token key={a.id} a={a} sub={`${clock(a.start)}${a.status === "confirmed" ? " ✓" : a.start < now.min - 15 ? ", late" : ""}`} onOpen={show(a)} onDrop={drop(a)} />)}{booked.length === 0 && <Empty>Nobody else is booked today</Empty>}</div></section>
        <section className="zone wait" data-part="Waiting" data-zone="wait"><h2>Waiting <Count value={wait.length} /></h2><div className="lane">{wait.map((a) => <Token key={a.id} a={a} sub={`For ${a.roomName.toLowerCase()}`} onOpen={show(a)} onDrop={drop(a)} />)}{wait.length === 0 && <Empty>Nobody is waiting</Empty>}</div></section>
        <div className="rooms" data-part="Rooms">{me.rooms.map((r) => { const a = at("inroom").find((x) => x.room === r.id); return <Room key={r.id} room={r} a={a} now={now.min} next={wait.find((x) => x.room === r.id)} token={a ? <Token key={a.id} a={a} sub={a.what} onOpen={show(a)} onDrop={drop(a)} /> : null} />; })}</div>
        <section className="zone desk" data-part="To pay" data-zone="desk"><h2>{money ? "To pay" : "Desk"} {money && <Count value={desk.length} />}</h2><div className="lane">{desk.map((a) => <Token key={a.id} a={a} sub={`${inr(a.due)} due`} onOpen={() => (a.invoice ? open({ kind: "bill", id: a.invoice }) : open({ kind: "visit", id: a.id }))} />)}{desk.length === 0 && <Empty>{money ? "All paid up" : fine && can("clinical") ? "Drop a person here to finish the visit" : me.role === "tenant" ? "You bill your own patients" : "Reception takes the payment"}</Empty>}</div></section>
        <section className="zone home" data-part="Gone home"><h2>Gone home <Count value={home.length} /></h2><div className="pile">{home.map((a) => <Token key={a.id} a={a} sub="" tiny onOpen={show(a)} />)}</div>
          {money && h.data && <p className="sum"><Count value={h.data.collected} money /><span>collected today</span></p>}</section>
      </motion.div>
      <p className="tip">{fine ? "Drag a person to the next place, or tap to see more." : "Tap a person to see more."} <Key /></p>
    </LayoutGroup></Wait>
  );
}
export function Key() { const { me } = useApp(); return <span className="key">{me.doctors.map((x) => <span key={x.id}><i className={`tone-${x.tone}`} />{x.short}</span>)}</span>; }

function Room({ room, a, token, next, now }: { room: { id: number; name: string; plan: string }; a: Card | undefined; token: ReactNode; next: Card | undefined; now: number }) {
  const app = useApp();
  // Someone who starts early or late still gets the full length of the treatment.
  const gone = a ? now - (a.began ?? a.start) : 0, rest = a ? a.mins - gone : 0, part = a ? Math.min(1, Math.max(0.04, gone / a.mins)) : 0;
  const says = next ? (next.hold ? `${first(next.name)} is next, when ${/ is with /.test(next.hold) ? next.short : "the room"} is free` : next.next ? null : `${first(next.name)} is next. ${next.short} starts it`) : null;
  return (
    <section className={`room ${a ? "live" : ""} ${a ? `tone-${a.tone}` : ""}`} data-zone={`room-${room.id}`} aria-label={room.name}>
      <Plan kind={room.plan} what={a?.what ?? ""} />
      <h3>{room.name}<span>{a ? (rest <= 0 ? "Time is up" : `${rest} min left`) : "Free"}</span></h3>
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

