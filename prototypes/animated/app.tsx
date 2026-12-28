import { AnimatePresence, LayoutGroup, motion, MotionConfig, useAnimationControls, type PanInfo } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import * as c from "../shared/clinic";
import { LATER, WORKS } from "../shared/about";
import { addDays, clock, daysFrom, dmy, initials, inr, NOW, plural, TODAY, weekday } from "../shared/format";
import { Icon, type IconName } from "../shared/icons";
import type { Appt, Clinic, Id, Invoice, Item, Mode, Pack, User } from "../shared/types";
import { Count, usePanel } from "../shared/ui";
import { ConsentForm, FileLog, FinishForm, type Look, NewPatientForm, SignedIn } from "../shared/forms";
import { CONSENT_VISIT, EXAMPLE, type Screen, useStage } from "../shared/stage";
import { useClinic, type Desk } from "../shared/useClinic";

// ANIMATED: the clinic as a live floor. People are tokens, and every change is a movement you can follow.

type View = "floor" | "time" | "people" | "money" | "stock";
type Panel =
  | { kind: "visit"; id: Id } | { kind: "person"; id: Id } | { kind: "bill"; id: Id } | { kind: "item"; id: Id }
  | { kind: "rx"; id: Id } | { kind: "finish"; id: Id } | { kind: "consent"; id: Id } | { kind: "book"; fresh?: boolean; who?: Id; doctor?: Id; date?: string; start?: number } | { kind: "about" };
interface Props { d: Desk; open: (p: Panel) => void }
const LOOK: Look = { btn: "btn", quiet: "btn ghost", pills: "chips", hint: "hush", error: "warn" };

const MODES: Mode[] = ["UPI", "Cash", "Card", "Bank transfer"];
const springy = { type: "spring", stiffness: 260, damping: 24, mass: 0.9 } as const;
const fine = typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches;

function App() {
  const d = useClinic();
  const [view, setView] = useState<View>("floor");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [q, setQ] = useState("");
  const tabs: [View, string, IconName][] = [["floor", "Today", "today"], ["time", "Diary", "diary"], ["people", "Patients", "people"]];
  if (c.can(d.role, "money")) tabs.push(["money", "Money", "money"]);
  if (c.can(d.role, "stock")) tabs.push(["stock", "Stock", "stock"]);
  const place = tabs.findIndex((t) => t[0] === view);
  const last = useRef(place);
  const dir = place >= last.current ? 1 : -1;
  useEffect(() => { last.current = place; }, [place]);
  const HOME: Record<View, Screen> = { floor: "today", time: "diary", people: "patients", money: "money", stock: "stock" };
  const OPEN: Partial<Record<Panel["kind"], Screen>> = { visit: "visit", person: "patient", bill: "pay", item: "item", rx: "prescription", book: "book", finish: "finish", consent: "consent" };
  useStage(panel?.kind === "book" && panel.fresh ? "new" : (panel && OPEN[panel.kind]) ?? HOME[view], d.me, (x, role) => {
    const ex = EXAMPLE[role]; setQ("");
    setView(x === "diary" || x === "book" || x === "new" ? "time" : x === "patients" || x === "patient" || x === "prescription" ? "people" : x === "money" || x === "pay" ? "money" : x === "stock" || x === "item" ? "stock" : "floor");
    const bill = c.openBills(d.s).find((i) => i.patient === "p8") ?? c.openBills(d.s)[0];
    setPanel(x === "visit" ? { kind: "visit", id: ex.visit } : x === "finish" ? { kind: "finish", id: ex.finish } : x === "consent" ? { kind: "consent", id: CONSENT_VISIT } : x === "patient" ? { kind: "person", id: ex.patient } : x === "prescription" ? { kind: "rx", id: ex.rx } : x === "item" ? { kind: "item", id: "thuja" } : x === "book" || x === "new" ? { kind: "book", fresh: x === "new" } : x === "pay" && bill ? { kind: "bill", id: bill.id } : null);
    window.scrollTo({ top: 0 });
  }, d.login);
  const changed = (_: User) => { setPanel(null); setQ(""); setView("floor"); };
  const props: Props = { d, open: setPanel };
  const found = q.trim() ? c.search(d.s, q).slice(0, 6) : [];
  return (
    <MotionConfig reducedMotion="user" transition={springy}>
      <div className="shell">
        <nav className="rail" data-part="Rail" aria-label="Main">
          {tabs.map(([v, label, icon]) => <button key={v} aria-current={v === view ? "page" : undefined} onClick={() => { setView(v); window.scrollTo({ top: 0 }); }}>{v === view && <motion.i layoutId="blob" className="blob" />}<Icon n={icon} size={24} /><span>{label}</span></button>)}
        </nav>
        <div className="body">
          <header>
            <strong className="brand">The Skin Studio</strong>
            <div className="find" data-part="Search"><Icon n="search" /><input id="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a patient" aria-label="Find a patient by name, mobile or ID" autoComplete="off" />
              <AnimatePresence>{q.trim() && <motion.ul className="found" initial={{ opacity: 0, scale: 0.94, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}>
                {found.map((p) => <li key={p.id}><button onClick={() => { setPanel({ kind: "person", id: p.id }); setQ(""); }}><Face name={p.name} /><b>{p.name}</b><span>{p.mobile}</span></button></li>)}
                {found.length === 0 && <li className="none">No patient matches “{q}”.</li>}
              </motion.ul>}</AnimatePresence></div>
            <SignedIn d={d} onChange={changed} />
          </header>
          <p className="demo"><b>DEMO DATA</b> Clock fixed at {clock(NOW)}, {dmy(TODAY)}. <button onClick={() => setPanel({ kind: "about" })}>What works here</button></p>
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.main key={d.me.id + view} initial={{ opacity: 0, x: 90 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -90 * dir, transition: { duration: 0.16 } }}>
              {view === "floor" && <Floor {...props} />}
              {view === "time" && <River {...props} />}
              {view === "people" && <People {...props} />}
              {view === "money" && <Till {...props} />}
              {view === "stock" && <Shelf {...props} />}
            </motion.main>
          </AnimatePresence>
        </div>
      </div>
      <AnimatePresence>
        {panel && <Drawer key={panel.kind + ("id" in panel ? panel.id : "")} close={() => setPanel(null)}>
          {panel.kind === "visit" && <VisitPanel {...props} id={panel.id} close={() => setPanel(null)} />}
          {panel.kind === "person" && <PersonPanel {...props} id={panel.id} />}
          {panel.kind === "bill" && <PayPanel d={d} id={panel.id} close={() => setPanel(null)} />}
          {panel.kind === "item" && <ItemPanel d={d} id={panel.id} />}
          {panel.kind === "rx" && <RxPanel d={d} id={panel.id} close={() => setPanel(null)} />}
          {panel.kind === "finish" && <FinishForm d={d} id={panel.id} look={LOOK} done={() => setPanel(null)} />}
          {panel.kind === "consent" && <ConsentForm d={d} id={panel.id} look={LOOK} done={() => setPanel(null)} />}
          {panel.kind === "book" && <BookPanel key={String(panel.fresh ?? false)} d={d} start={panel} fresh={(x, who) => setPanel({ ...panel, fresh: x, ...(who ? { who } : {}) })} close={() => setPanel(null)} />}
          {panel.kind === "about" && <><h2>What works here</h2><ul className="ticks">{WORKS.map((w) => <li key={w}><Icon n="check" size={20} />{w}</li>)}</ul><p>{LATER}</p><button className="btn ghost" onClick={() => { d.reset(); setPanel(null); setView("floor"); }}>Start the demo again</button></>}
        </Drawer>}
      </AnimatePresence>
      <div className="toasts" role="status" aria-live="polite"><AnimatePresence mode="popLayout">
        {d.note && <motion.div key={d.note.id} className={d.note.bad ? "toast bad" : "toast"} initial={{ opacity: 0, y: -50, scale: 0.7 }} animate={d.note.bad ? { opacity: 1, y: 0, scale: 1, x: [0, -10, 9, -6, 3, 0] } : { opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.8, y: -30 }} transition={{ ...springy, x: { duration: 0.45 } }}>
          <Icon n={d.note.bad ? "alert" : "check"} /><span>{d.note.say}</span>{d.note.undo ? <button onClick={d.undo}>Undo</button> : <button onClick={d.hush}>OK</button>}</motion.div>}
      </AnimatePresence></div>
    </MotionConfig>
  );
}

function Drawer({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = usePanel(close);
  const [wide] = useState(() => matchMedia("(min-width: 760px)").matches);
  return (
    <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.target === e.currentTarget && close()}>
      <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" className="drawer" initial={wide ? { x: "105%", rotate: 2 } : { y: "105%" }} animate={wide ? { x: 0, rotate: 0 } : { y: 0 }} exit={wide ? { x: "105%" } : { y: "105%" }}>
        <button className="x" onClick={close} aria-label="Close"><Icon n="close" /></button>{children}
      </motion.div>
    </motion.div>
  );
}
const tone = (doctor: Id): string => `tone-${doctor}`;
function Face({ name, doctor }: { name: string; doctor?: Id }) { return <span className={`face ${doctor ? tone(doctor) : ""}`}>{initials(name)}</span>; }
function Allergy({ s, id }: { s: Clinic; id: Id }) {
  const a = c.patient(s, id).allergies;
  return a.length ? <motion.p className="allergy" initial={{ scale: 0.8 }} animate={{ scale: 1 }}><Icon n="alert" size={20} />Allergic to {a.join(" and ").toLowerCase()}</motion.p> : null;
}

// ---------- the floor ----------
type Zone = "door" | "wait" | "desk" | Id;
function Token({ a, s, sub, onOpen, onDrop }: { a: Appt; s: Clinic; sub: string; onOpen: () => void; onDrop?: (z: Zone) => void }) {
  const p = c.patient(s, a.patient);
  const moved = useRef(false);
  const end = (_: unknown, info: PanInfo) => {
    const hit = document.elementsFromPoint(info.point.x - window.scrollX, info.point.y - window.scrollY).map((e) => e.closest<HTMLElement>("[data-zone]")).find(Boolean);
    document.querySelectorAll(".over").forEach((e) => e.classList.remove("over"));
    if (hit?.dataset["zone"]) onDrop?.(hit.dataset["zone"]);
    setTimeout(() => { moved.current = false; }, 60);
  };
  const drag = (_: unknown, info: PanInfo) => {
    moved.current = true;
    const hit = document.elementsFromPoint(info.point.x - window.scrollX, info.point.y - window.scrollY).map((e) => e.closest<HTMLElement>("[data-zone]")).find(Boolean);
    document.querySelectorAll(".over").forEach((e) => e !== hit && e.classList.remove("over"));
    hit?.classList.add("over");
  };
  return (
    <motion.button layout layoutId={`t-${a.id}`} className={`token ${tone(a.doctor)}`} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}
      drag={fine && Boolean(onDrop)} dragSnapToOrigin dragMomentum={false} whileDrag={{ scale: 1.12, zIndex: 50 }} onDrag={drag} onDragEnd={end}
      onClick={() => { if (!moved.current) onOpen(); }}>
      <span className="face">{initials(p.name)}{p.allergies.length > 0 && <i className="flag" title="Has an allergy" />}</span>
      <span className="who"><b>{p.name}</b><span>{sub}</span></span>
    </motion.button>
  );
}
function Floor({ d, open }: Props) {
  const { s, role, me } = d;
  const t = c.day(s, TODAY);
  const g = c.glance(s);
  const money = c.can(role, "money");
  const booked = t.filter((a) => a.status === "booked"), wait = t.filter((a) => a.status === "arrived");
  const unpaid = (a: Appt): Invoice | undefined => s.invoices.find((i) => i.id === a.invoice && c.due(i) > 0);
  const desk = t.filter((a) => a.status === "done" && unpaid(a));
  const home = t.filter((a) => a.status === "done" && !unpaid(a));
  /** One tap: does the step, or opens the short form the step needs. */
  const go = (a: Appt) => { const n = c.nextStep(s, a, me); if (n?.ask) open({ kind: n.ask, id: a.id }); else d.act((x, r) => c.step(x, a.id, r)); };
  const drop = (a: Appt) => (z: Zone) => {
    if (z === "door" || (z === "wait" && a.status === "arrived") || (z === a.room && a.status === "inroom")) return;
    if (z === "wait" && a.status === "booked") { d.act((x, r) => c.step(x, a.id, r)); return; }
    if (z === "desk" && a.status === "inroom") { if (c.treats(me, a)) open({ kind: "finish", id: a.id }); else d.act((x, r) => c.finish(x, a.id, r, { skin: null, action: "", note: "" })); return; }
    if (z === a.room && a.status !== "inroom" && c.treats(me, a) && !c.consented(s, a) && !c.hold(s, a.id)) { open({ kind: "consent", id: a.id }); return; }
    if (z === a.room && (a.status === "arrived" || a.status === "booked")) {
      d.act((x, r) => { if (a.status === "arrived") return c.step(x, a.id, r); const one = c.step(x, a.id, r); return one.ok ? c.step(one.s, a.id, r) : one; });
      return;
    }
    const name = c.patient(s, a.patient).name;
    d.act(() => ({ ok: false, say: a.status === "inroom" ? `Finish ${name} by moving the token to the desk.` : `${name} is booked for the ${c.roomName(a.room).toLowerCase()}.` }));
  };
  const visit = (a: Appt) => () => open({ kind: "visit", id: a.id });
  return (
    <LayoutGroup>
      <div className="floor">
        <section className="zone door" data-part="Arriving" data-zone="door"><h2>Arriving <Count value={booked.length} /></h2><div className="lane">{booked.map((a) => <Token key={a.id} a={a} s={s} sub={clock(a.start)} onOpen={visit(a)} onDrop={drop(a)} />)}</div></section>
        <section className="zone wait" data-part="Waiting" data-zone="wait"><h2>Waiting <Count value={wait.length} /></h2><div className="lane">{wait.map((a) => <Token key={a.id} a={a} s={s} sub={`For ${c.roomName(a.room).toLowerCase()}`} onOpen={visit(a)} onDrop={drop(a)} />)}{wait.length === 0 && <p className="hush">Nobody is waiting</p>}</div></section>
        <div className="rooms" data-part="Rooms">
          {d.rooms.map((r) => { const a = t.find((x) => x.status === "inroom" && x.room === r.id); return <Room key={r.id} id={r.id} name={r.name} a={a} s={s} token={a ? <Token key={a.id} a={a} s={s} sub={c.svc(a.service).name} onOpen={visit(a)} onDrop={drop(a)} /> : null} finish={a && c.treats(me, a) ? () => open({ kind: "finish", id: a.id }) : undefined} next={wait.find((x) => x.room === r.id)} hold={(n) => { const first = c.patient(s, n.patient).name.split(" ")[0]; return c.hold(s, n.id) ? `${first} is next, when ${c.doctorName(n.doctor)} is free` : c.treats(me, n) ? null : `${first} is next. ${c.doctorName(n.doctor)} starts it`; }} word={(n) => (c.consented(s, n) ? "Start next" : "Get consent")} start={go} />; })}
        </div>
        <section className="zone desk" data-part="To pay" data-zone="desk"><h2>{money ? "To pay" : "Desk"} <Count value={desk.length} /></h2><div className="lane">{desk.map((a) => { const i = unpaid(a); return <Token key={a.id} a={a} s={s} sub={money && i ? `${inr(c.due(i))} due` : "Paying"} onOpen={() => (money && i ? open({ kind: "bill", id: i.id }) : open({ kind: "visit", id: a.id }))} />; })}{desk.length === 0 && <p className="hush">{money ? "All paid up" : fine ? "Drop a person here to finish the visit" : "Reception takes the payment"}</p>}</div></section>
        <section className="zone home" data-part="Gone home"><h2>Gone home <Count value={home.length} /></h2><div className="pile">{home.map((a) => <motion.button layout layoutId={`t-${a.id}`} key={a.id} className={`token tiny ${tone(a.doctor)}`} onClick={visit(a)} aria-label={c.patient(s, a.patient).name}><span className="face">{initials(c.patient(s, a.patient).name)}</span></motion.button>)}</div>
          {money && <p className="sum"><Count value={g.collected} money /><span>collected today</span></p>}</section>
      </div>
      <p className="tip">{fine ? "Drag a person to the next place, or tap to see more." : "Tap a person to see more."} <Key d={d} /></p>
    </LayoutGroup>
  );
}
function Key({ d }: { d: Desk }) { return <span className="key">{d.doctors.map((x) => <span key={x.id}><i className={tone(x.id)} />{x.short}</span>)}</span>; }

function Room({ id, name, a, token, finish, next, hold, word, start }: { id: Id; name: string; a: Appt | undefined; s: Clinic; token: ReactNode; finish: (() => void) | undefined; next: Appt | undefined; hold: (a: Appt) => string | null; word: (a: Appt) => string; start: (a: Appt) => void }) {
  const why = next ? hold(next) : null;
  // Someone who starts early still gets the full length of the treatment.
  const rest = a ? Math.min(a.mins, a.start + a.mins - NOW) : 0;
  const part = a ? Math.min(1, Math.max(0.04, 1 - rest / a.mins)) : 0;
  const over = a ? rest <= 0 : false;
  return (
    <section className={`room ${a ? "live" : ""} ${a ? tone(a.doctor) : ""}`} data-zone={id} aria-label={name}>
      <Plan id={id} service={a?.service} />
      <h3>{name}<span>{a ? (over ? "Time is up" : `${rest} min left`) : "Free"}</span></h3>
      <div className="seat">{token}</div>
      <div className="foot">
        <div className="fill"><motion.i initial={false} animate={{ scaleX: part }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} /></div>
        {a ? (finish ? <motion.button whileTap={{ scale: 0.92 }} className="btn small" onClick={finish}>Finish</motion.button> : <p className="hold">{c.doctorName(a.doctor)} finishes this</p>) : next && why ? <p className="hold">{why}</p> : next ? <motion.button whileTap={{ scale: 0.92 }} className="btn small" onClick={() => start(next)}>{word(next)}</motion.button> : null}
      </div>
    </section>
  );
}
/** A floor plan of each room, seen from above. The equipment moves only while it is in use. */
function Plan({ id, service }: { id: Id; service: Id | undefined }) {
  const bed = <g className="bed"><rect x="120" y="62" width="150" height="66" rx="16" /><rect className="pillow" x="128" y="72" width="28" height="46" rx="10" /></g>;
  return (
    <svg className="plan" viewBox="0 0 400 190" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path className="doorway" d="M14 190v-44a44 44 0 0 1 44 44" />
      {(id === "r1" || id === "r4") && <><rect className="desk-top" x="150" y="70" width="110" height="50" rx="10" /><circle className="chair" cx="205" cy="42" r="17" /><circle className="chair" cx="180" cy="150" r="17" /><circle className="chair" cx="232" cy="150" r="17" />
        <g className="talk"><circle cx="300" cy="60" r="7" /><circle cx="322" cy="60" r="7" /><circle cx="344" cy="60" r="7" /></g></>}
      {id === "r2" && <>{bed}<rect className="unit" x="316" y="48" width="46" height="70" rx="10" /><path className="arm" d="M316 82H282" /><g className="beam"><rect x="268" y="56" width="5" height="78" rx="2" /></g></>}
      {id === "r3" && <>{bed}<circle className="unit" cx="332" cy="84" r="32" />
        {service === "hifut" && <g className="wave"><circle cx="332" cy="84" r="34" /><circle cx="332" cy="84" r="34" /><circle cx="332" cy="84" r="34" /></g>}
        {service === "hydraf" && <g className="bubble">{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={308 + i * 12} cy={104 - (i % 2) * 10} r={4 + (i % 3) * 2} />)}</g>}
        {service === "prp" && <g className="spin"><path d="M332 60v48M308 84h48" /></g>}</>}
    </svg>
  );
}

// ---------- the river of time ----------
const START = 600, SPAN = 540;
function River({ d, open }: Props) {
  const { s } = d;
  const [by, setBy] = useState<"doctor" | "room" | "machine">("doctor");
  const [date, setDate] = useState(TODAY);
  const box = useRef<HTMLDivElement>(null);
  const lanes = by === "doctor" ? d.doctors.map((x) => ({ id: x.id, name: x.short })) : by === "room" ? d.rooms : c.MACHINES;
  const list = c.day(s, date).filter((a) => a.status !== "cancelled" && (by !== "machine" || a.machine));
  const days = Array.from({ length: 11 }, (_, i) => addDays(TODAY, i - 3)).filter((x) => weekday(x) !== "Sunday");
  useEffect(() => { const el = box.current; if (el) el.scrollLeft = ((NOW - START) / SPAN) * el.scrollWidth - el.clientWidth / 2; }, []);
  const drop = (a: Appt, info: PanInfo): boolean => {
    const el = box.current?.querySelector<HTMLElement>(".track");
    if (!el) return false;
    const mins = Math.round(((info.offset.x / el.clientWidth) * SPAN) / 15) * 15;
    const lane = document.elementsFromPoint(info.point.x - window.scrollX, info.point.y - window.scrollY).map((e) => e.closest<HTMLElement>("[data-lane]")).find(Boolean)?.dataset["lane"];
    const doctor = by === "doctor" && lane ? lane : a.doctor;
    if (mins === 0 && doctor === a.doctor) return true;
    return d.act((x, r) => c.move(x, a.id, { date, start: a.start + mins, doctor }, r));
  };
  return (
    <>
      <div className="bar-top">
        <div className="days">{days.map((x) => <button key={x} aria-pressed={x === date} onClick={() => setDate(x)}>{x === date && <motion.i layoutId="day" className="blob" />}<span>{x === TODAY ? "Today" : weekday(x).slice(0, 3)}</span><b>{x.slice(8)}</b></button>)}</div>
        <div className="seg" role="group" aria-label="Lanes">{(d.role === "tenant" ? (["doctor"] as const) : (["doctor", "room", "machine"] as const)).map((x) => <button key={x} aria-pressed={by === x} onClick={() => setBy(x)}>{by === x && <motion.i layoutId="by" className="blob" />}<span>By {x}</span></button>)}</div>
        <button className="btn" onClick={() => open({ kind: "book", date: date < TODAY ? TODAY : date })}><Icon n="plus" />Book</button>
      </div>
      <div className="river" ref={box} data-part="River">
        <div className="track">
          <div className="hours">{Array.from({ length: 10 }, (_, i) => <span key={i} style={{ left: `${(i / 9) * 100}%` }}>{clock(START + i * 60).replace(":00", "")}</span>)}</div>
          {date === TODAY && <div className="nowline" style={{ left: `${((NOW - START) / SPAN) * 100}%` }}><b>Now</b></div>}
          <LayoutGroup>
            {lanes.map((l) => (
              <div className="stream" key={l.id} data-lane={l.id} onClick={(e) => {
                if (e.target !== e.currentTarget) return;
                const r = e.currentTarget.getBoundingClientRect();
                const start = START + Math.floor((((e.clientX - r.left) / r.width) * SPAN) / 15) * 15;
                open({ kind: "book", date, start, ...(by === "doctor" ? { doctor: l.id } : {}) });
              }}>
                <h3>{l.name}</h3>
                {by === "doctor" && c.away(s, l.id, date).map((b) => <span key={b.start} className="away" style={{ left: `${((b.start - START) / SPAN) * 100}%`, width: `${(b.mins / SPAN) * 100}%` }}>{b.why}</span>)}
                {list.filter((a) => a[by] === l.id).map((a) => <Leaf key={a.id} a={a} s={s} live={a.status === "booked" || a.status === "arrived"} open={() => open({ kind: "visit", id: a.id })} drop={(i) => drop(a, i)} />)}
              </div>
            ))}
          </LayoutGroup>
        </div>
      </div>
      <p className="tip">{fine ? "Drag a visit to move it. Tap an empty place to book." : "Tap a visit to move it. Tap an empty place to book."} <Key d={d} /></p>
    </>
  );
}
function Leaf({ a, s, live, open, drop }: { a: Appt; s: Clinic; live: boolean; open: () => void; drop: (i: PanInfo) => boolean }) {
  const ctl = useAnimationControls();
  const moved = useRef(false);
  return (
    <motion.button layout layoutId={`b-${a.id}`} className={`leaf ${a.status} ${tone(a.doctor)}`} style={{ left: `${((a.start - START) / SPAN) * 100}%`, width: `calc(${(a.mins / SPAN) * 100}% - 3px)` }}
      drag={fine && live} dragSnapToOrigin dragMomentum={false} whileDrag={{ scale: 1.06, zIndex: 40 }} onDragStart={() => { moved.current = true; }}
      onDragEnd={(_, i) => { if (!drop(i)) void ctl.start({ rotate: [0, -4, 4, -3, 2, 0], transition: { duration: 0.45 } }); setTimeout(() => { moved.current = false; }, 60); }}
      animate={ctl} onClick={() => { if (!moved.current) open(); }} title={`${c.patient(s, a.patient).name}, ${c.svc(a.service).name}, ${clock(a.start)}`}>
      {a.mins < 30 ? <b className="ini">{initials(c.patient(s, a.patient).name)}</b> : <><b>{c.patient(s, a.patient).name.split(" ")[0]}</b><span>{c.svc(a.service).name}</span></>}
    </motion.button>
  );
}
function BookPanel({ d, start, fresh, close }: { d: Desk; fresh: (x: boolean, who?: Id) => void; start: { fresh?: boolean; who?: Id; doctor?: Id; date?: string; start?: number }; close: () => void }) {
  const [who, setWho] = useState<Id | null>(start.who ?? null);
  const [service, setService] = useState<Id | null>(null);
  const [doctor, setDoctor] = useState<Id>(start.doctor ?? (d.role === "tenant" || d.role === "doctor" ? d.me.id : "an"));
  const [date, setDate] = useState(start.date && start.date >= TODAY ? start.date : TODAY);
  const [at, setAt] = useState<number | null>(start.start ?? null);
  const [q, setQ] = useState("");
  const p = who ? d.s.patients.find((x) => x.id === who) : undefined;
  // A tenant's patient sees the tenant doctor, and everyone else a clinic doctor.
  const docs = d.doctors.filter((x) => (!service || x.does.includes(service)) && (!p || (x.id === c.TENANT) === c.tenantPatient(p)));
  useEffect(() => { if (docs[0] && !docs.some((x) => x.id === doctor)) setDoctor(docs[0].id); }, [service, who]);
  const free = useMemo(() => (who && service ? d.free({ patient: who, service, doctor, date }) : []), [d.s, who, service, doctor, date]);
  const why = who && service && at !== null ? d.clash({ patient: who, service, doctor, date, start: at }) : null;
  const near = why && at !== null ? [...free].sort((a, b) => Math.abs(a - at) - Math.abs(b - at)).slice(0, 4).sort((a, b) => a - b) : [];
  const days = Array.from({ length: 8 }, (_, i) => addDays(TODAY, i)).filter((x) => weekday(x) !== "Sunday");
  const list = c.search(d.s, q).slice(0, 5);
  if (start.fresh) return <><h2>New patient</h2><NewPatientForm d={d} look={LOOK} back={() => fresh(false)} done={(id) => fresh(false, id)} /></>;
  return (
    <>
      <h2>Book a visit</h2>
      <AnimatePresence mode="popLayout" initial={false}>
        {who ? <motion.button key="picked" className="picked" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={() => setWho(null)}><Face name={c.patient(d.s, who).name} doctor={doctor} /><b>{c.patient(d.s, who).name}</b><span>Change</span></motion.button>
          : <motion.div key="pick" className="stack" exit={{ opacity: 0 }}><input id="book-who" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or mobile" aria-label="Name or mobile" autoComplete="off" />
            <div className="picks">{list.map((p) => <button key={p.id} onClick={() => setWho(p.id)}><Face name={p.name} /><b>{p.name}</b></button>)}</div>
            <button className="btn ghost" onClick={() => fresh(true)}><Icon n="plus" size={20} />New patient</button>
          </motion.div>}
      </AnimatePresence>
      <h3>Treatment</h3><div className="chips">{c.SERVICES.filter((x) => d.doctors.some((y) => y.does.includes(x.id) && (!p || (y.id === c.TENANT) === c.tenantPatient(p)))).map((x) => <button key={x.id} aria-pressed={service === x.id} onClick={() => setService(x.id)}>{x.name}</button>)}</div>
      <h3>Doctor</h3><div className="chips">{docs.map((x) => <button key={x.id} aria-pressed={doctor === x.id} onClick={() => setDoctor(x.id)}>{x.short}</button>)}</div>
      <h3>Day</h3><div className="days">{days.map((x) => <button key={x} aria-pressed={x === date} onClick={() => setDate(x)}>{x === date && <motion.i layoutId="bookday" className="blob" />}<span>{x === TODAY ? "Today" : weekday(x).slice(0, 3)}</span><b>{x.slice(8)}</b></button>)}</div>
      {who && service && <><h3>Time</h3>
        {why && <motion.p className="warn" role="alert" key={why} initial={{ x: 0 }} animate={{ x: [0, -8, 8, -5, 0] }}>{why} {near.length ? "Close by:" : ""}</motion.p>}
        <div className="chips">{(why && near.length ? near : free.filter((t, i) => i % 2 === 0 || t === at)).map((t) => <motion.button layout key={t} aria-pressed={at === t} onClick={() => setAt(t)}>{clock(t)}</motion.button>)}</div>
        {free.length === 0 && !why && <p className="hush">Nothing is free that day.</p>}</>}
      <button className="btn" disabled={!who || !service || at === null || Boolean(why)} onClick={() => { if (who && service && at !== null && d.act((s, r) => c.book(s, { patient: who, service, doctor, date, start: at }, r))) close(); }}>{at !== null && !why && who && service ? `Book ${clock(at)}` : "Book"}</button>
    </>
  );
}
function VisitPanel({ d, open, id, close }: Props & { id: Id; close: () => void }) {
  const a = c.appt(d.s, id);
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(TODAY);
  if (!a) return null;
  const p = c.patient(d.s, a.patient);
  const live = a.status === "booked" || a.status === "arrived";
  const pack = d.s.packs.find((k) => k.id === a.pack);
  const st = c.nextStep(d.s, a, d.me);
  const free = moving ? d.free({ patient: a.patient, service: a.service, doctor: a.doctor, room: a.room, date }, a.id) : [];
  const days = Array.from({ length: 6 }, (_, i) => addDays(TODAY, i)).filter((x) => weekday(x) !== "Sunday");
  return (
    <>
      <motion.span className={`face xl ${tone(a.doctor)}`} initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}>{initials(p.name)}</motion.span>
      <h2>{p.name}</h2><p>{c.svc(a.service).name} with {c.doctorName(a.doctor)}<br />{dmy(a.date)}, {clock(a.start)} to {clock(a.start + a.mins)}</p>
      <Path status={a.status} />
      <Allergy s={d.s} id={p.id} />{pack && <Ring k={pack} />}
      {moving ? <><div className="days">{days.map((x) => <button key={x} aria-pressed={x === date} onClick={() => setDate(x)}>{x === date && <motion.i layoutId="mday" className="blob" />}<span>{x === TODAY ? "Today" : weekday(x).slice(0, 3)}</span><b>{x.slice(8)}</b></button>)}</div>
        <div className="chips">{free.map((t) => <button key={t} onClick={() => { if (d.act((s, r) => c.move(s, a.id, { date, start: t }, r))) close(); }}>{clock(t)}</button>)}</div>{free.length === 0 && <p className="hush">Nothing is free that day.</p>}</>
        : <div className="stack">
          {st ? <button className="btn" onClick={() => { if (st.ask) open({ kind: st.ask, id: a.id }); else if (d.act((s, r) => c.step(s, a.id, r))) close(); }}>{st.word}</button> : a.date === TODAY && (a.status === "arrived" || a.status === "inroom") && <p className="hush">{c.doctorName(a.doctor)} {a.status === "arrived" ? "starts" : "finishes"} this visit.</p>}
          {live && a.date >= TODAY && <button className="btn ghost" onClick={() => setMoving(true)}>Move to another time</button>}
          <button className="btn ghost" onClick={() => open({ kind: "person", id: p.id })}>Open patient</button>
          {live && a.date >= TODAY && <div className="two">{a.status === "booked" && c.late(a) && <button className="btn ghost" onClick={() => { if (d.act((s, r) => c.close(s, a.id, "noshow", r))) close(); }}>Did not come</button>}<button className="btn ghost" onClick={() => { if (d.act((s, r) => c.close(s, a.id, "cancelled", r))) close(); }}>Cancel visit</button></div>}
        </div>}
    </>
  );
}
function Path({ status }: { status: Appt["status"] }) {
  const at = ["booked", "arrived", "inroom", "done"].indexOf(status);
  if (at < 0) return <p className="warn">{c.STATUS[status]}</p>;
  return <div className="path" role="img" aria-label={`Now: ${c.STATUS[status]}`}><div className="rope"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: at / 3 }} transition={{ delay: 0.15, duration: 0.6 }} /></div>{["Booked", "Waiting", "In room", "Done"].map((w, i) => <span key={w} className={i <= at ? "on" : ""}><motion.i initial={{ scale: 0 }} animate={{ scale: i === at ? 1.5 : 1 }} transition={{ ...springy, delay: 0.1 + i * 0.1 }} />{w}</span>)}</div>;
}
/** One arc per session. A used session shrinks away. */
function Ring({ k }: { k: Pack }) {
  const l = c.left(k), gap = 0.05, one = 1 / k.total;
  return (
    <div className="ring" data-part="Package"><svg viewBox="0 0 120 120" width="120" height="120" role="img" aria-label={`${l} of ${k.total} sessions left`}>
      {Array.from({ length: k.total }, (_, i) => <motion.circle key={i} cx="60" cy="60" r="48" pathLength={1} strokeDasharray={`${one - gap} 1`} transform={`rotate(${-90 + i * one * 360} 60 60)`} initial={{ opacity: 0 }} animate={{ opacity: i < l ? 1 : 0.18 }} transition={{ delay: i * 0.05 }} />)}
      <text x="60" y="58" textAnchor="middle">{l}</text><text className="sm" x="60" y="78" textAnchor="middle">left</text></svg>
      <p><b>{k.name}</b><br />Use before {dmy(k.expiry)}{daysFrom(TODAY, k.expiry) < 30 ? `, ${plural(daysFrom(TODAY, k.expiry), "day")} away` : ""}</p></div>
  );
}

// ---------- people ----------
function People({ d, open }: Props) {
  const inside = new Map(c.day(d.s, TODAY).filter((a) => a.status === "arrived" || a.status === "inroom").map((a) => [a.patient, a]));
  const list = [...d.s.patients].sort((a, b) => Number(inside.has(b.id)) - Number(inside.has(a.id)) || a.name.localeCompare(b.name));
  return <div className="crowd" data-part="Patients">{list.map((p, i) => { const a = inside.get(p.id); const due = c.can(d.role, "money") ? c.dueOf(d.s, p.id) : 0; return (
    <motion.button key={p.id} className={a ? `person here ${tone(a.doctor)}` : "person"} initial={{ opacity: 0, scale: 0.6, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ ...springy, delay: Math.min(i * 0.022, 0.5) }} whileHover={{ y: -6 }} whileTap={{ scale: 0.95 }} onClick={() => open({ kind: "person", id: p.id })}>
      <span className="face">{initials(p.name)}</span><b>{p.name}</b><span>{a ? (a.status === "inroom" ? "In the clinic, in room" : "In the clinic, waiting") : p.concern || p.mobile}</span>{due > 0 && <em>{inr(due)} due</em>}</motion.button>); })}</div>;
}
function PersonPanel({ d, open, id }: Props & { id: Id }) {
  const p = c.patient(d.s, id);
  const bill = c.openBills(d.s).find((i) => i.patient === id);
  const story = c.story(d.s, id, d.me);
  return (
    <>
      <motion.span className="face xl" initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}>{initials(p.name)}</motion.span>
      <h2>{p.name}</h2><p>{p.age ? `${p.age} years, ` : ""}{p.no}, {p.mobile}{p.concern && <><br />{p.concern}</>}{p.guardian && <><br />Guardian: {p.guardian}</>}{c.tenantPatient(p) && d.role !== "tenant" && <><br />Patient of {c.doctorName(c.TENANT)}</>}</p>
      <Allergy s={d.s} id={id} />
      <div className="stack">
        {c.writes(d.me, p) && <button className="btn" onClick={() => open({ kind: "rx", id })}>Write a prescription</button>}
        <div className="two"><button className="btn ghost" onClick={() => open({ kind: "book", who: id })}>Book a visit</button>{c.can(d.role, "money") && bill && <button className="btn ghost" onClick={() => open({ kind: "bill", id: bill.id })}>Take {inr(c.due(bill))}</button>}</div>
      </div>
      {c.packsOf(d.s, id).map((k) => <Ring key={k.id} k={k} />)}
      <ol className="story" data-part="Story"><motion.i className="vine" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.9, ease: "easeOut", delay: 0.2 }} />{story.map((m, i) => <motion.li key={m.kind + m.id} className={m.kind} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ ...springy, delay: 0.25 + Math.min(i * 0.06, 0.6) }}><time>{dmy(m.date)}</time><b>{m.title}</b><span>{m.detail}</span></motion.li>)}{story.length === 0 && <li>Nothing yet. This is a new patient.</li>}</ol>
      <FileLog d={d} id={id} />
    </>
  );
}
function RxPanel({ d, id, close }: { d: Desk; id: Id; close: () => void }) {
  const p = c.patient(d.s, id);
  const last = d.s.rx.find((x) => x.patient === id);
  const [on, setOn] = useState<Id[]>([]);
  const [advice, setAdvice] = useState("");
  const [weeks, setWeeks] = useState(2);
  const [ok, setOk] = useState(false);
  const items = d.s.items.filter((i) => i.dose && c.mayPrescribe(d.me, i));
  const chosen = on.flatMap((x) => items.filter((i) => i.id === x));
  const warn = c.warnings(p, chosen);
  const flip = (x: Id) => { setOk(false); setOn((o) => (o.includes(x) ? o.filter((y) => y !== x) : [...o, x])); };
  return (
    <LayoutGroup>
      <h2>Prescription for {p.name}</h2><Allergy s={d.s} id={id} />
      {last && on.length === 0 && last.lines.some((l) => items.some((i) => i.id === l.item)) && <button className="btn ghost" onClick={() => { setOn(last.lines.map((l) => l.item)); setAdvice(last.advice); }}>Repeat the last one</button>}
      <div data-part="Lines" className={`paper ${warn.length && !ok ? "alarm" : ""}`}><AnimatePresence initial={false}>{chosen.map((i) => <motion.button layout layoutId={`rx-${i.id}`} key={i.id} className="line" onClick={() => flip(i.id)} aria-label={`Remove ${i.name}`}><b>{i.name}</b><span>{i.dose}</span><Icon n="close" size={18} /></motion.button>)}</AnimatePresence>{chosen.length === 0 && <p>Tap a medicine below. It drops in here.</p>}</div>
      {warn.length > 0 && <motion.div className="warn" role="alert" initial={{ x: 0 }} animate={{ x: [0, -10, 10, -6, 0] }}>{warn.map((w) => <p key={w}>{w}</p>)}<label className="tick"><input id="rx-ok" type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />I have checked this with the patient</label></motion.div>}
      {([["Medicine", "Homeopathy"], ["Retail", "Creams and products"]] as [Item["kind"], string][]).filter(([k]) => items.some((i) => i.kind === k)).map(([k, title]) => <div key={k}><h3>{title}</h3><div className="chips">{items.filter((i) => i.kind === k && !on.includes(i.id)).map((i) => <motion.button layout layoutId={`rx-${i.id}`} key={i.id} onClick={() => flip(i.id)}>{i.name}</motion.button>)}</div></div>)}
      <label>Advice<textarea id="rx-advice" rows={2} value={advice} onChange={(e) => setAdvice(e.target.value)} /></label>
      <h3>See again on {dmy(addDays(TODAY, weeks * 7))}</h3><div className="chips">{[1, 2, 4].map((w) => <button key={w} aria-pressed={weeks === w} onClick={() => setWeeks(w)}>{plural(w, "week")}</button>)}</div>
      <button className="btn" disabled={!on.length || (warn.length > 0 && !ok)} onClick={() => { if (d.act((s, r) => c.prescribe(s, id, on, advice, addDays(TODAY, weeks * 7), r, ok))) close(); }}><Icon n="lock" size={20} />Finalise and lock</button>
      <p className="hush">Signed by {c.signature(d.me.id)}.{items.every((i) => i.kind !== "Medicine") ? " Homeopathic medicines need a registered homeopath." : ""}</p>
    </LayoutGroup>
  );
}

// ---------- the till ----------
function Till({ d, open }: Props) {
  const g = c.glance(d.s);
  const top = Math.max(1, ...Object.values(g.modes));
  const list = c.openBills(d.s);
  return (
    <div className="till">
      <section className="piles" data-part="Closing"><div className="big"><Count value={g.collected} money /><span>collected today, of {inr(g.billed)} billed</span></div>
        <div className="cols">{MODES.map((m, i) => <div key={m}><b>{inr(g.modes[m])}</b><div className="col"><motion.i className={`m${i}`} initial={{ scaleY: 0 }} animate={{ scaleY: g.modes[m] / top }} transition={{ ...springy, delay: i * 0.07 }} /></div><span>{m === "Bank transfer" ? "Bank" : m}</span></div>)}</div></section>
      <section className="owed" data-part="Dues"><h2>Still to collect <Count value={g.dues} money /></h2>
        <AnimatePresence initial={false}>{list.map((i) => <motion.button layout key={i.id} className="tube" exit={{ opacity: 0, x: 200, scale: 0.8 }} whileTap={{ scale: 0.98 }} onClick={() => open({ kind: "bill", id: i.id })}>
          <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: c.paid(i) / c.total(i) }} transition={{ ...springy, delay: 0.1 }} /><Face name={c.patient(d.s, i.patient).name} /><span><b>{c.patient(d.s, i.patient).name}</b><span>{i.lines.map((l) => l.label).join(", ")}{c.age(i) ? `, ${plural(c.age(i), "day")} old` : ", today"}</span></span><strong>{inr(c.due(i))}</strong></motion.button>)}</AnimatePresence>
        {list.length === 0 && <p className="hush">Nobody owes anything.</p>}</section>
    </div>
  );
}
function PayPanel({ d, id, close }: { d: Desk; id: Id; close: () => void }) {
  const i = d.s.invoices.find((x) => x.id === id);
  const owe = i ? c.due(i) : 0;
  const [paise, setPaise] = useState(owe);
  const [text, setText] = useState(String(owe / 100));
  const [mode, setMode] = useState<Mode>("UPI");
  const [done, setDone] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  if (!i) return null;
  const sum = c.total(i), had = c.paid(i);
  const set = (p: number) => { setPaise(p); setText(String(p / 100)); };
  const bad = !Number.isFinite(paise) || paise <= 0 ? "Enter an amount above ₹0." : paise > owe ? `Only ${inr(owe)} is due.` : "";
  const share = done ? had / sum : Math.min(1, (had + (bad ? 0 : paise)) / sum);
  return (
    <>
      <h2>{c.patient(d.s, i.patient).name}</h2><p>{i.id}, {i.lines.map((l) => `${l.label}${l.qty > 1 ? ` × ${l.qty}` : ""}`).join(", ")}</p>
      <div className={`gauge ${done && owe === 0 ? "full" : ""}`}><svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="96" className="base" /><motion.circle cx="110" cy="110" r="96" className="plan-pay" transform="rotate(-90 110 110)" initial={{ pathLength: 0 }} animate={{ pathLength: share }} /><motion.circle cx="110" cy="110" r="96" className="has" transform="rotate(-90 110 110)" initial={{ pathLength: 0 }} animate={{ pathLength: had / sum }} />{done && <motion.path d="M74 112 100 138 148 84" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.35, duration: 0.35 }} />}</svg>
        {done && Array.from({ length: 12 }, (_, k) => <motion.i key={k} className={`spark m${k % 4}`} initial={{ x: 0, y: 0, scale: 1 }} animate={{ x: Math.cos(k * 0.524) * 135, y: Math.sin(k * 0.524) * 135, scale: 0 }} transition={{ duration: 0.9, ease: "easeOut", delay: 0.2 }} />)}
        {!done && <p><b>{inr(bad ? 0 : paise)}</b><span>of {inr(owe)} due</span></p>}</div>
      {done ? <><p className="center" role="status">{owe > 0 ? `${inr(owe)} is still due.` : "Fully paid."}</p><button className="btn" onClick={close}>Done</button></> : <>
        <label>Amount<input id="pay-amount" inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); setPaise(Math.round(Number(e.target.value.replace(/[,₹\s]/g, "")) * 100)); }} /></label>
        <input id="pay-slide" type="range" aria-label="Slide the amount" min={0} max={owe} step={10_000} value={Number.isFinite(paise) ? Math.min(paise, owe) : 0} onChange={(e) => set(Number(e.target.value))} />
        {bad && <p className="warn" role="alert">{bad}</p>}
        <div className="chips">{MODES.map((m) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}</div>
        <button className="btn" disabled={Boolean(bad)} onClick={() => { if (d.act((s, r) => c.pay(s, id, paise, mode, r), true)) setDone(true); }}>Take {inr(bad ? 0 : paise)}</button>
        {c.can(d.role, "cancelInvoice") && had === 0 && (why === null ? <button className="btn ghost" onClick={() => setWhy("")}>Cancel this bill</button> : <div className="warn"><label>Why cancel it?<input id="void-why" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example, entered twice" /></label><button className="btn" disabled={!why.trim()} onClick={() => { if (d.act((s, r) => c.cancelInvoice(s, id, why, r))) close(); }}>Cancel {i.id}</button></div>)}</>}
    </>
  );
}

// ---------- the shelf ----------
function Vial({ i, big = false }: { i: Item; big?: boolean }) {
  const f = c.flags(i);
  const mood = f.includes("low") || f.includes("expired") ? "bad" : f.includes("soon") ? "soon" : "good";
  const lvl = Math.min(1, c.usable(i) / i.full);
  return (
    <span className={`vial ${mood} ${big ? "xl" : ""}`} aria-hidden="true">
      <i className="cap" /><i className="neck" />
      <span className="glass">
        <motion.span className="liquid" initial={{ y: "100%" }} animate={{ y: `${100 - lvl * 92}%` }} transition={{ type: "spring", stiffness: 60, damping: 11 }}>
          <svg viewBox="0 0 120 10" preserveAspectRatio="none"><path d="M0 10V5q15-5 30 0t30 0 30 0 30 0v5z" /></svg>
        </motion.span>
        <i className="shine" />
      </span>
    </span>
  );
}
function Shelf({ d, open }: Props) {
  const rank = (i: Item) => { const f = c.flags(i); return f.includes("expired") ? 0 : f.includes("low") ? 1 : f.includes("soon") ? 2 : 3; };
  const list = [...d.s.items].sort((a, b) => rank(a) - rank(b));
  return <div className="shelf" data-part="Shelf">{list.map((i, n) => { const f = c.flags(i); return (
    <motion.button layout key={i.id} className="jar" initial={{ opacity: 0, y: -60 }} animate={{ opacity: 1, y: 0 }} transition={{ ...springy, delay: n * 0.04 }} whileHover={{ y: -6, rotate: -2 }} whileTap={{ scale: 0.94 }} onClick={() => open({ kind: "item", id: i.id })}>
      <Vial i={i} /><b>{i.name}</b><span><Count value={c.usable(i)} /> {i.unit}{c.usable(i) === 1 ? "" : "s"}</span><em className={f[0] ?? "fine"}>{f[0] ? (f[0] === "soon" ? "Expiring soon" : c.FLAG_NAME[f[0]]) : "Good"}</em></motion.button>); })}</div>;
}
function ItemPanel({ d, id }: { d: Desk; id: Id }) {
  const [who, setWho] = useState<Id>("");
  const [sure, setSure] = useState("");
  const [qty, setQty] = useState(1);
  const i = d.s.items.find((x) => x.id === id);
  if (!i) return null;
  const next = c.nextBatch(i);
  const warn = who ? d.warn(i.id, who) : null;
  return (
    <>
      <div className="hero"><Vial i={i} big /><div><h2>{i.name}</h2><p>{plural(c.usable(i), i.unit)} you can use.<br />Order more at {i.reorder}.</p></div></div>
      <ul className="layers" data-part="Batches"><AnimatePresence initial={false}>{c.byExpiry(i).map((b) => { const dead = c.expired(b.expiry); return <motion.li layout key={b.no} className={dead ? "dead" : b === next ? "next" : ""} exit={{ opacity: 0, y: 60, rotate: 8 }}><span><b>Batch {b.no}</b><span>{dead ? "Expired" : "Expires"} {dmy(b.expiry)}</span></span><strong><Count value={b.qty} /></strong>{dead ? (c.can(d.role, "adjust") ? <button className="btn small" onClick={() => { if (sure !== b.no) setSure(b.no); else d.act((s, r) => c.bin(s, i.id, b.no, r)); }}>{sure === b.no ? "Yes, write off" : "Write off"}</button> : <em>Owner writes off</em>) : <em>{b === next ? "Goes first" : "After"}</em>}</motion.li>; })}</AnimatePresence></ul>
      {i.kind === "Consumable" ? <p>Treatments use this up. Finishing a session takes it off by itself.</p> : <>
        <label>Sell to<select id="sell-who" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose a patient</option>{d.buyers(i.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        {i.kind === "Medicine" && <p className="hush">Only people with a prescription for this from the last 90 days.</p>}
        <div className="qty"><button aria-label="One fewer" disabled={qty < 2} onClick={() => setQty(qty - 1)}>−</button><output>{qty}</output><button aria-label="One more" onClick={() => setQty(qty + 1)}>+</button></div>
        {warn && <p className="warn" role="alert">{warn}</p>}
        <button className="btn" disabled={!who || Boolean(warn && !c.can(d.role, "clinical"))} onClick={() => { if (d.act((s, r) => c.sell(s, i.id, qty, who, r))) setQty(1); }}>Sell for {inr(i.paise * qty)}</button></>}
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
