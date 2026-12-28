import { AnimatePresence, motion, MotionConfig, useAnimationControls, type PanInfo } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import * as c from "../shared/clinic";
import { LATER, WORKS } from "../shared/about";
import { addDays, clock, dayLabel, daysFrom, dmy, inr, NOW, plural, TODAY, weekday } from "../shared/format";
import { Icon, type IconName } from "../shared/icons";
import type { Appt, Clinic, Id, Invoice, Mode, Role } from "../shared/types";
import { Count, usePanel } from "../shared/ui";
import { type Screen, useStage } from "../shared/stage";
import { useClinic, type Desk } from "../shared/useClinic";

// PROFESSIONAL: everything on one desk. List on the left, details beside it, hands on the keyboard.

type View = "today" | "schedule" | "patients" | "billing" | "stock" | "log";
type Pick =
  | { kind: "patient"; id: Id; appt?: Id; tab?: Tab } | { kind: "item"; id: Id }
  | { kind: "book"; who?: Id; doctor?: Id; date?: string; start?: number } | { kind: "about" };
type Tab = "overview" | "rx" | "bills";
interface Props { d: Desk; pick: Pick | null; set: (p: Pick | null) => void }

const MODES: Mode[] = ["UPI", "Cash", "Card", "Bank transfer"];
const quick = { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] } as const;

function App() {
  const d = useClinic();
  const [view, setView] = useState<View>("today");
  const [pick, set] = useState<Pick | null>({ kind: "patient", id: "p6", appt: "t6" });
  const [beside, setBeside] = useState(() => matchMedia("(min-width: 1180px)").matches);
  const [touched, setTouched] = useState(false);
  const [q, setQ] = useState("");
  const find = useRef<HTMLInputElement>(null);
  useEffect(() => { const m = matchMedia("(min-width: 1180px)"); const f = () => setBeside(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  const choose = (p: Pick | null) => { setTouched(true); set(p); };
  const open = c.openBills(d.s).length, fix = d.s.items.filter((i) => c.flags(i).some((f) => f !== "soon")).length;
  const tabs: [View, string, IconName, number?][] = [["today", "Today", "today"], ["schedule", "Diary", "diary"], ["patients", "Patients", "people"]];
  if (c.can(d.role, "money")) tabs.push(["billing", "Money", "money", open]);
  if (c.can(d.role, "stock")) tabs.push(["stock", "Stock", "stock", fix]);
  if (d.role === "owner") tabs.push(["log", "Activity", "info"]);
  const go = (v: View) => { setView(v); window.scrollTo({ top: 0 }); };
  const setRole = (r: Role) => { d.setRole(r); if (((view === "billing") && !c.can(r, "money")) || (view === "stock" && !c.can(r, "stock")) || (view === "log" && r !== "owner")) go("today"); if (pick?.kind === "item") set(null); };

  const beyond = pick && (beside || touched);
  const at: Screen = beyond && pick.kind === "book" ? "book" : beyond && pick.kind === "item" ? "item"
    : beyond && pick.kind === "patient" && pick.tab === "rx" ? "prescription" : beyond && pick.kind === "patient" && pick.tab === "bills" ? "pay"
    : view === "patients" ? (beyond && pick.kind === "patient" ? "patient" : "patients") : view === "schedule" ? "diary" : view === "billing" ? "money" : view === "stock" ? "stock" : beyond && !beside && pick.kind === "patient" ? "visit" : "today";
  useStage(at, (x) => {
    d.setRole("owner"); setQ("");
    go(x === "diary" || x === "book" ? "schedule" : x === "patients" || x === "patient" || x === "prescription" ? "patients" : x === "money" || x === "pay" ? "billing" : x === "stock" || x === "item" ? "stock" : "today");
    setTouched(["visit", "book", "patient", "prescription", "pay", "item"].includes(x));
    set(x === "book" ? { kind: "book" } : x === "item" || x === "stock" ? { kind: "item", id: "thuja" } : x === "prescription" ? { kind: "patient", id: "p7", tab: "rx" } : x === "pay" || x === "money" ? { kind: "patient", id: "p8", tab: "bills" }
      : x === "patient" || x === "patients" ? { kind: "patient", id: "p8" } : x === "visit" ? { kind: "patient", id: "p8", appt: "t9" } : { kind: "patient", id: "p6", appt: "t6" });
  });
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const t = e.target as HTMLElement;
    if (e.key === "Escape" && t === find.current) { setQ(""); find.current?.blur(); return; }
    if (/INPUT|SELECT|TEXTAREA/.test(t.tagName) || e.metaKey || e.ctrlKey || e.altKey) { if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); find.current?.focus(); } return; }
    if (e.key === "/") { e.preventDefault(); find.current?.focus(); }
    else if (e.key.toLowerCase() === "b") choose({ kind: "book" });
    else if (/^[1-6]$/.test(e.key)) { const x = tabs[Number(e.key) - 1]; if (x) go(x[0]); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);

  const found = q.trim() ? c.search(d.s, q).slice(0, 7) : [];
  const props: Props = { d, pick, set: choose };
  const show = pick && (beside || touched);
  return (
    <MotionConfig reducedMotion="user" transition={quick}>
      <div className="app">
        <nav aria-label="Main" data-part="Menu">
          <strong className="brand">The Skin Studio</strong>
          {tabs.map(([v, label, icon, n], i) => <button key={v} className={v} aria-current={v === view ? "page" : undefined} onClick={() => go(v)} title={`${label} (${i + 1})`}>{v === view && <motion.i layoutId="tab" className="mark" />}<Icon n={icon} size={20} /><span>{label}</span>{n ? <b>{n}</b> : null}</button>)}
        </nav>
        <div className="side">
          <header>
            <div className="find" data-part="Search"><Icon n="search" size={20} /><input ref={find} id="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a patient" aria-label="Find a patient by name, mobile or ID" autoComplete="off"
              onKeyDown={(e) => { const p = found[0]; if (e.key === "Enter" && p) { choose({ kind: "patient", id: p.id }); setQ(""); e.currentTarget.blur(); } }} /><kbd>/</kbd>
              <AnimatePresence>{q.trim() && <motion.ul className="found" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{found.map((p) => <li key={p.id}><button onClick={() => { choose({ kind: "patient", id: p.id }); setQ(""); }}><b>{p.name}</b><span>{p.no}</span><span>{p.mobile}</span></button></li>)}{found.length === 0 && <li className="none">No patient matches “{q}”.</li>}</motion.ul>}</AnimatePresence></div>
            <button className="btn" onClick={() => choose({ kind: "book" })}><Icon n="plus" size={18} />Book<kbd>B</kbd></button>
            <label className="role"><span className="sr">Show the app as</span><select id="role" value={d.role} onChange={(e) => setRole(e.target.value as Role)}><option value="owner">Owner</option><option value="doctor">Doctor</option><option value="reception">Reception</option></select></label>
          </header>
          <p className="demo"><b>DEMO DATA</b><span>Clock fixed at {clock(NOW)}, {dmy(TODAY)}</span><button onClick={() => choose({ kind: "about" })}>What works here</button></p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.main key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
              {view === "today" && <Today {...props} go={go} />}
              {view === "schedule" && <Schedule {...props} />}
              {view === "patients" && <Patients {...props} />}
              {view === "billing" && <Billing {...props} />}
              {view === "stock" && <Stock {...props} />}
              {view === "log" && <Activity s={d.s} />}
            </motion.main>
          </AnimatePresence>
        </div>
        {beside ? <aside aria-label="Details">{pick ? <Details key={pickKey(pick)} {...props} go={go} pick={pick} /> : <div className="blank"><p>Choose a row to see the details here.</p></div>}</aside>
          : <AnimatePresence>{show && <Over key="over" close={() => { set(null); }}><Details key={pickKey(pick)} {...props} go={go} pick={pick} /></Over>}</AnimatePresence>}
      </div>
      <div className="toasts" role="status" aria-live="polite"><AnimatePresence mode="popLayout">{d.note && <motion.div key={d.note.id} className={d.note.bad ? "toast bad" : "toast"} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}><Icon n={d.note.bad ? "alert" : "check"} size={20} /><span>{d.note.say}</span>{d.note.undo ? <button onClick={d.undo}>Undo</button> : <button onClick={d.hush}>OK</button>}</motion.div>}</AnimatePresence></div>
    </MotionConfig>
  );
}
const pickKey = (p: Pick): string => p.kind + ("id" in p ? p.id : "") + (p.kind === "book" ? `${p.start ?? ""}${p.doctor ?? ""}${p.date ?? ""}${p.who ?? ""}` : "");
function Over({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = usePanel(close);
  return <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.target === e.currentTarget && close()}><motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" className="over" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}><button className="x" onClick={close} aria-label="Close"><Icon n="close" /></button>{children}</motion.div></motion.div>;
}
function State({ a }: { a: Appt }) {
  const at = { booked: 1, arrived: 2, inroom: 3, done: 4, noshow: 0, cancelled: 0 }[a.status];
  return <span className={`state ${a.status}`}><span className="steps" aria-hidden="true">{[1, 2, 3, 4].map((i) => <motion.i key={i} initial={false} animate={{ scaleX: i <= at ? 1 : 0 }} />)}</span>{c.STATUS[a.status]}</span>;
}

// ---------- today ----------
type Filter = "open" | "arrived" | "inroom" | "booked" | "done";
function Today({ d, pick, set, go }: Props & { go: (v: View) => void }) {
  const { s, role } = d;
  const [f, setF] = useState<Filter>("open");
  const all = c.day(s, TODAY);
  const shut = (a: Appt) => a.status === "done" || a.status === "noshow" || a.status === "cancelled";
  const fits = (a: Appt, x: Filter) => (x === "open" ? !shut(a) : x === "done" ? shut(a) : a.status === x);
  const list = all.filter((a) => fits(a, f));
  const g = c.glance(s);
  const money = c.can(role, "money");
  const follow = s.follows.filter((x) => !x.done && x.date <= TODAY);
  const sel = pick?.kind === "patient" ? pick.appt : undefined;
  const move = (e: React.KeyboardEvent) => {
    const i = list.findIndex((a) => a.id === sel);
    const to = e.key === "ArrowDown" || e.key === "j" ? i + 1 : e.key === "ArrowUp" || e.key === "k" ? i - 1 : -9;
    const a = list[to];
    if (a) { e.preventDefault(); set({ kind: "patient", id: a.patient, appt: a.id }); document.getElementById(`row-${a.id}`)?.focus(); }
  };
  const names: [Filter, string][] = [["open", "Open"], ["arrived", "Waiting"], ["inroom", "In room"], ["booked", "To come"], ["done", "Closed"]];
  const n = (x: Filter) => all.filter((a) => fits(a, x)).length;
  return (
    <>
      <dl className="figures" data-part="Figures">
        <div><dt>Seen</dt><dd><Count value={g.seen} /><small> of {g.expected}</small></dd></div>
        <div><dt>Waiting</dt><dd><Count value={g.waiting} /></dd></div>
        <div><dt>No-shows</dt><dd><Count value={g.noshow} /></dd></div>
        {money && <><div><dt>Billed</dt><dd><Count value={g.billed} money /></dd></div><div><dt>Collected</dt><dd><Count value={g.collected} money /></dd></div><div><dt>All dues</dt><dd className="hot"><Count value={g.dues} money /></dd></div></>}
      </dl>
      <Strip s={s} sel={sel} set={set} />
      <div className="bar-top"><h1>Today's queue</h1><div className="seg">{names.map(([x, label]) => <button key={x} aria-pressed={f === x} onClick={() => setF(x)}>{f === x && <motion.i layoutId="filter" className="mark" />}<span>{label} {n(x)}</span></button>)}</div></div>
      <table onKeyDown={move} data-part="Queue">
        <thead><tr><th>Time</th><th>Patient</th><th>Treatment</th><th>Status</th>{money && <th className="n">Due</th>}<th><span className="sr">Next step</span></th></tr></thead>
        <tbody><AnimatePresence initial={false}>
          {list.map((a) => { const p = c.patient(s, a.patient), st = c.nextStep(a), due = c.dueOf(s, a.patient); return (
            <motion.tr layout="position" key={a.id} id={`row-${a.id}`} tabIndex={0} aria-selected={sel === a.id} className={a.status} exit={{ opacity: 0 }}
              onClick={() => set({ kind: "patient", id: a.patient, appt: a.id })} onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === "Enter") { if (st) d.act((x, r) => c.step(x, a.id, r)); else set({ kind: "patient", id: a.patient, appt: a.id }); } if (e.key === " ") { e.preventDefault(); set({ kind: "patient", id: a.patient, appt: a.id }); } }}>
              <td className="time">{clock(a.start)}</td><td className="name"><b>{p.name}</b>{p.allergies.length > 0 && <span className="alg" title={`Allergic to ${p.allergies.join(", ")}`}><Icon n="alert" size={16} /><span className="sr">Has an allergy</span></span>}</td>
              <td className="what">{c.svc(a.service).name}<span>{c.doctorName(a.doctor)}</span></td><td className="st"><State a={a} /></td>
              {money && <td className="n due">{due > 0 ? inr(due) : ""}</td>}
              <td className="go">{st && <button className={a.status === "inroom" ? "btn small" : "btn small line"} onClick={(e) => { e.stopPropagation(); d.act((x, r) => c.step(x, a.id, r)); }}>{st}</button>}</td>
            </motion.tr>); })}</AnimatePresence></tbody>
      </table>
      {list.length === 0 && <p className="empty">Nobody is in this list now.</p>}
      <p className="keys">In the list: <kbd>↑</kbd> <kbd>↓</kbd> to move, <kbd>Enter</kbd> for the next step. Anywhere: <kbd>/</kbd> to find, <kbd>B</kbd> to book, <kbd>1</kbd> to <kbd>6</kbd> for pages.</p>
      <div className="pair">
        <section><h2>Call today</h2><ul className="plain"><AnimatePresence initial={false}>{follow.map((x) => <motion.li layout key={x.id} exit={{ opacity: 0, x: 24 }}><button className="t" onClick={() => set({ kind: "patient", id: x.patient })}><b>{c.patient(s, x.patient).name}</b><span>{x.why}</span></button><button className="btn small line" onClick={() => d.act((y) => c.tick(y, x.id))}>Called</button></motion.li>)}</AnimatePresence>{follow.length === 0 && <li className="empty">All calls are done.</li>}</ul></section>
        {c.can(role, "stock") && <section><h2>Stock to fix</h2><ul className="plain">{s.items.filter((i) => c.flags(i).some((x) => x !== "soon")).map((i) => <li key={i.id}><button className="t" onClick={() => { go("stock"); set({ kind: "item", id: i.id }); }}><b>{i.name}</b><span>{c.flags(i).map((x) => c.FLAG_NAME[x]).join(", ")}. {plural(c.usable(i), i.unit)} usable</span></button></li>)}</ul></section>}
      </div>
    </>
  );
}
/** The whole day on three thin lines, one per doctor. */
function Strip({ s, sel, set }: { s: Clinic; sel: Id | undefined; set: (p: Pick) => void }) {
  const at = (m: number) => `${((m - 600) / 540) * 100}%`;
  return (
    <div className="strip" data-part="Day lines" aria-label="The day by doctor">
      {c.DOCTORS.map((x) => <div key={x.id}><span>{x.short}</span><div className="line">
        {s.blocks.filter((b) => b.doctor === x.id && b.date === TODAY).map((b) => <i key={b.start} className="off" style={{ left: at(b.start), width: `${(b.mins / 540) * 100}%` }} />)}
        {c.day(s, TODAY).filter((a) => a.doctor === x.id && a.status !== "cancelled").map((a) => <motion.button layout key={a.id} className={`${a.status} ${sel === a.id ? "sel" : ""}`} style={{ left: at(a.start), width: `calc(${(a.mins / 540) * 100}% - 2px)` }} title={`${clock(a.start)} ${c.patient(s, a.patient).name}`} aria-label={`${clock(a.start)} ${c.patient(s, a.patient).name}`} onClick={() => set({ kind: "patient", id: a.patient, appt: a.id })} />)}
        <em style={{ left: at(NOW) }} /></div></div>)}
      <div className="scale"><span /><div className="line">{[600, 720, 840, 960, 1080].map((m) => <small key={m} style={{ left: at(m) }}>{clock(m).replace(":00", "")}</small>)}</div></div>
    </div>
  );
}

// ---------- schedule ----------
const PX = 1.3, OPEN = 600, SHUT = 1140;
function Schedule({ d, pick, set }: Props) {
  const [date, setDate] = useState(TODAY);
  const [by, setBy] = useState<"doctor" | "room" | "machine">("doctor");
  const [week, setWeek] = useState(false);
  const [doc, setDoc] = useState("an");
  const box = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))).filter((x) => weekday(x) !== "Sunday");
  const cols = week ? days.map((x) => ({ id: x, name: `${weekday(x).slice(0, 3)} ${x.slice(8)}` })) : by === "doctor" ? c.DOCTORS.map((x) => ({ id: x.id, name: x.short })) : by === "room" ? c.ROOMS : c.MACHINES;
  const inCol = (a: Appt, id: string) => a.status !== "cancelled" && (week ? a.date === id && a.doctor === doc : a.date === date && a[by] === id);
  const shift = (n: number) => { let x = addDays(date, week ? n * 7 : n); if (weekday(x) === "Sunday") x = addDays(x, n > 0 ? 1 : -1); setDate(x); };
  const drop = (a: Appt, i: PanInfo): boolean => {
    const col = document.elementsFromPoint(i.point.x - window.scrollX, i.point.y - window.scrollY).map((e) => e.closest<HTMLElement>("[data-col]")).find(Boolean)?.dataset["col"];
    const start = a.start + Math.round(i.offset.y / PX / 15) * 15;
    const to = { date: week && col ? col : a.date, start, doctor: !week && by === "doctor" && col ? col : a.doctor };
    if (to.date === a.date && to.start === a.start && to.doctor === a.doctor) return true;
    return d.act((s, r) => c.move(s, a.id, to, r));
  };
  return (
    <>
      <div className="bar-top">
        <div className="flip"><button aria-label="Earlier" onClick={() => shift(-1)}><Icon n="back" /></button><button aria-label="Later" onClick={() => shift(1)}><Icon n="next" /></button></div>
        <h1>{week ? `Week of ${dmy(days[0] ?? date)}` : `${dayLabel(date)}, ${dmy(date)}`}</h1>
        {date !== TODAY && <button className="btn small line" onClick={() => setDate(TODAY)}>Today</button>}
        <div className="seg"><button aria-pressed={!week} onClick={() => setWeek(false)}>{!week && <motion.i layoutId="span" className="mark" />}<span>Day</span></button><button aria-pressed={week} onClick={() => setWeek(true)}>{week && <motion.i layoutId="span" className="mark" />}<span>Week</span></button></div>
        {week ? <select id="week-doc" aria-label="Doctor" value={doc} onChange={(e) => setDoc(e.target.value)}>{c.DOCTORS.map((x) => <option key={x.id} value={x.id}>{x.short}</option>)}</select>
          : <select id="by" aria-label="Columns" value={by} onChange={(e) => setBy(e.target.value as "doctor")}><option value="doctor">By doctor</option><option value="room">By room</option><option value="machine">By machine</option></select>}
      </div>
      <div className="grid-wrap" ref={box} data-part="Grid">
        <div className="grid" style={{ gridTemplateColumns: `62px repeat(${cols.length}, minmax(${week ? 112 : 132}px, 1fr))` }}>
          <span className="corner" />{cols.map((x) => <b key={x.id} className={week && x.id === TODAY ? "today" : ""}>{x.name}</b>)}
          <div className="hours" style={{ height: (SHUT - OPEN) * PX }}>{Array.from({ length: 9 }, (_, i) => <span key={i} style={{ top: i * 60 * PX }}>{clock(OPEN + i * 60).replace(":00", "")}</span>)}</div>
          {cols.map((x) => (
            <div className="col" key={x.id + String(week)} data-col={x.id} style={{ height: (SHUT - OPEN) * PX }} onClick={(e) => {
              if (e.target !== e.currentTarget) return;
              const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
              const start = OPEN + Math.floor(y / PX / 15) * 15;
              set({ kind: "book", start, date: week ? x.id : date, ...(week ? { doctor: doc } : by === "doctor" ? { doctor: x.id } : {}) });
            }}>
              {(week || by === "doctor") && d.s.blocks.filter((b) => b.doctor === (week ? doc : x.id) && b.date === (week ? x.id : date)).map((b) => <span key={b.start} className="away" style={{ top: (b.start - OPEN) * PX, height: b.mins * PX }}>{b.why}</span>)}
              {!week && by === "doctor" && x.id === "me" && <span className="away" style={{ top: 0, height: 360 * PX }}>Starts at 4 PM</span>}
              {d.s.appts.filter((a) => inCol(a, x.id)).map((a) => <Slot key={a.id} a={a} s={d.s} on={pick?.kind === "patient" && pick.appt === a.id} open={() => set({ kind: "patient", id: a.patient, appt: a.id })} drop={(i) => drop(a, i)} />)}
              {(week ? x.id : date) === TODAY && <i className="nowline" style={{ top: (NOW - OPEN) * PX }} />}
            </div>))}
        </div>
      </div>
      <p className="keys">Drag a visit to move it. A taken doctor, room or machine is refused, with the reason. Click an empty place to book.</p>
    </>
  );
}
function Slot({ a, s, on, open, drop }: { a: Appt; s: Clinic; on: boolean; open: () => void; drop: (i: PanInfo) => boolean }) {
  const ctl = useAnimationControls();
  const moved = useRef(false);
  const live = (a.status === "booked" || a.status === "arrived") && matchMedia("(pointer: fine)").matches;
  return <motion.button layout className={`slot ${a.status} ${on ? "sel" : ""} ${a.mins < 30 ? "short" : ""}`} style={{ top: (a.start - OPEN) * PX + 1, height: a.mins * PX - 2 }} drag={live} dragSnapToOrigin dragMomentum={false} whileDrag={{ zIndex: 30, scale: 1.03 }} animate={ctl}
    onDragStart={() => { moved.current = true; }} onDragEnd={(_, i) => { if (!drop(i)) void ctl.start({ x: [0, -6, 6, -3, 0], transition: { duration: 0.3 } }); setTimeout(() => { moved.current = false; }, 60); }} onClick={() => { if (!moved.current) open(); }}>
    <b>{c.patient(s, a.patient).name}</b><span>{c.svc(a.service).name}</span></motion.button>;
}

// ---------- lists ----------
function Patients({ d, pick, set }: Props) {
  const [sort, setSort] = useState<"name" | "last" | "due">("name");
  const money = c.can(d.role, "money");
  const last = (id: Id) => d.s.appts.filter((a) => a.patient === id && a.status === "done").map((a) => a.date).sort().at(-1) ?? "";
  const rows = d.s.patients.map((p) => ({ p, last: last(p.id), due: c.dueOf(d.s, p.id), pack: c.packsOf(d.s, p.id)[0] })).sort((a, b) => (sort === "due" ? b.due - a.due : sort === "last" ? b.last.localeCompare(a.last) : 0) || a.p.name.localeCompare(b.p.name));
  const head = (k: typeof sort, label: string, cl = "") => <th className={cl} aria-sort={sort === k ? (k === "name" ? "ascending" : "descending") : "none"}><button onClick={() => setSort(k)}>{label}{sort === k ? (k === "name" ? " ↑" : " ↓") : ""}</button></th>;
  return (
    <><div className="bar-top"><h1>Patients</h1><span className="tally">{rows.length}</span></div>
      <table className="people" data-part="Patient list"><thead><tr>{head("name", "Name")}<th>ID</th><th>Concern</th>{head("last", "Last visit")}<th>Package</th>{money && head("due", "Due", "n")}</tr></thead>
        <tbody>{rows.map(({ p, last: l, due, pack }) => <motion.tr layout="position" key={p.id} tabIndex={0} aria-selected={pick?.kind === "patient" && pick.id === p.id} onClick={() => set({ kind: "patient", id: p.id })} onKeyDown={(e) => e.key === "Enter" && set({ kind: "patient", id: p.id })}>
          <td className="name"><b>{p.name}</b>{p.allergies.length > 0 && <span className="alg" title={`Allergic to ${p.allergies.join(", ")}`}><Icon n="alert" size={16} /><span className="sr">Has an allergy</span></span>}</td><td className="id">{p.no}</td><td className="what">{p.concern}</td><td className="when">{l ? dmy(l) : "New"}</td><td className="pk">{pack ? `${c.left(pack)} of ${pack.total} left` : ""}</td>{money && <td className="n due">{due > 0 ? inr(due) : ""}</td>}</motion.tr>)}</tbody></table></>
  );
}
type Band = "all" | "today" | "week" | "older";
function Billing({ d, pick, set }: Props) {
  const [band, setBand] = useState<Band>("all");
  const g = c.glance(d.s);
  const all = c.openBills(d.s);
  const fits = (i: Invoice, b: Band) => b === "all" || (b === "today" ? c.age(i) === 0 : b === "week" ? c.age(i) > 0 && c.age(i) <= 7 : c.age(i) > 7);
  const sum = (b: Band) => all.filter((i) => fits(i, b)).reduce((t, i) => t + c.due(i), 0);
  const bands: [Band, string][] = [["all", "All dues"], ["today", "From today"], ["week", "1 to 7 days"], ["older", "Over 7 days"]];
  const list = all.filter((i) => fits(i, band));
  return (
    <><div className="bar-top"><h1>Money</h1></div>
      <div className="ages" data-part="Age of dues">{bands.map(([b, label]) => <button key={b} aria-pressed={band === b} onClick={() => setBand(b)}><span>{label}</span><b><Count value={sum(b)} money /></b>{band === b && <motion.i layoutId="band" className="under" />}</button>)}</div>
      <table className="bills" data-part="Dues"><thead><tr><th>Bill</th><th>Patient</th><th>For</th><th>Age</th><th>Paid</th><th className="n">Due</th></tr></thead>
        <tbody><AnimatePresence initial={false}>{list.map((i) => <motion.tr layout="position" key={i.id} tabIndex={0} exit={{ opacity: 0, x: 30 }} aria-selected={pick?.kind === "patient" && pick.id === i.patient} onClick={() => set({ kind: "patient", id: i.patient, tab: "bills" })} onKeyDown={(e) => e.key === "Enter" && set({ kind: "patient", id: i.patient, tab: "bills" })}>
          <td className="id">{i.id}</td><td className="name"><b>{c.patient(d.s, i.patient).name}</b></td><td className="what">{i.lines.map((l) => l.label).join(", ")}</td><td className="when">{c.age(i) === 0 ? "Today" : plural(c.age(i), "day")}</td><td className="pd"><span className="meter"><motion.i animate={{ width: `${(c.paid(i) / c.total(i)) * 100}%` }} /></span></td><td className="n due">{inr(c.due(i))}</td></motion.tr>)}</AnimatePresence></tbody></table>
      {list.length === 0 && <p className="empty">Nothing is due in this group.</p>}
      <h2>Closing summary for today</h2>
      <table className="closing" data-part="Closing"><thead><tr><th>Paid by</th><th className="n">Collected</th></tr></thead><tbody>{MODES.map((m) => <tr key={m}><td>{m}</td><td className="n"><Count value={g.modes[m]} money /></td></tr>)}<tr className="sum"><td>Total</td><td className="n"><Count value={g.collected} money /></td></tr></tbody></table></>
  );
}
function Stock({ d, pick, set }: Props) {
  const [only, setOnly] = useState(false);
  const rank = (f: c.Flag[]) => (f.includes("expired") ? 0 : f.includes("low") ? 1 : f.includes("soon") ? 2 : 3);
  const list = d.s.items.filter((i) => !only || c.flags(i).length > 0).sort((a, b) => rank(c.flags(a)) - rank(c.flags(b)) || a.name.localeCompare(b.name));
  return (
    <><div className="bar-top"><h1>Stock</h1><div className="seg"><button aria-pressed={!only} onClick={() => setOnly(false)}>{!only && <motion.i layoutId="only" className="mark" />}<span>All</span></button><button aria-pressed={only} onClick={() => setOnly(true)}>{only && <motion.i layoutId="only" className="mark" />}<span>Needs attention</span></button></div></div>
      <table className="stock" data-part="Stock list"><thead><tr><th>Item</th><th>Type</th><th className="n">Usable</th><th>Level</th><th>Next batch out</th><th>Attention</th></tr></thead><tbody>{list.map((i) => { const b = c.nextBatch(i), f = c.flags(i); return (
        <motion.tr layout="position" key={i.id} tabIndex={0} aria-selected={pick?.kind === "item" && pick.id === i.id} onClick={() => set({ kind: "item", id: i.id })} onKeyDown={(e) => e.key === "Enter" && set({ kind: "item", id: i.id })}>
          <td className="name"><b>{i.name}</b></td><td className="what">{i.kind}</td><td className="n"><Count value={c.usable(i)} /></td><td className="pd"><span className={`meter ${f.includes("low") ? "low" : ""}`}><motion.i animate={{ width: `${Math.min(100, (c.usable(i) / i.full) * 100)}%` }} /><u style={{ left: `${(i.reorder / i.full) * 100}%` }} title={`Order more at ${i.reorder}`} /></span></td><td className="when">{b ? `${b.no}, ${dmy(b.expiry)}` : "None"}</td><td className="fl">{f.map((x) => <span key={x} className={`flag ${x}`}>{x === "soon" ? "Expiring soon" : c.FLAG_NAME[x]}</span>)}</td></motion.tr>); })}</tbody></table>
      <p className="keys">The small mark on each level is the point to order more.</p></>
  );
}
function Activity({ s }: { s: Clinic }) {
  return <><div className="bar-top"><h1>Activity</h1></div><table className="log"><thead><tr><th>Time</th><th>Who</th><th>What</th></tr></thead><tbody>{s.log.map((l, i) => <tr key={s.log.length - i}><td className="time">{clock(l.time)}</td><td className="when">{c.ROLE_NAME[l.who]}</td><td className="name">{l.what}</td></tr>)}</tbody></table><p className="keys">Every booking, payment and cancellation in this demo is added here.</p></>;
}

// ---------- details ----------
function Details({ d, pick, set, go }: Props & { pick: Pick; go: (v: View) => void }) {
  return (
    <motion.div className="details" data-part="Details" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }}>
      {pick.kind === "patient" && <PatientPane d={d} set={set} id={pick.id} apptId={pick.appt} tab={pick.tab ?? "overview"} />}
      {pick.kind === "item" && <ItemPane d={d} id={pick.id} />}
      {pick.kind === "book" && <BookPane d={d} set={set} start={pick} />}
      {pick.kind === "about" && <><h2>What works here</h2><ul className="ticks">{WORKS.map((w) => <li key={w}><Icon n="check" size={18} />{w}</li>)}</ul><p>{LATER}</p><button className="btn line" onClick={() => { d.reset(); set({ kind: "patient", id: "p6", appt: "t6" }); go("today"); }}>Start the demo again</button></>}
    </motion.div>
  );
}
function PatientPane({ d, set, id, apptId, tab }: { d: Desk; set: (p: Pick | null) => void; id: Id; apptId: Id | undefined; tab: Tab }) {
  const setTab = (t: Tab) => set({ kind: "patient", id, tab: t, ...(apptId ? { appt: apptId } : {}) });
  const p = c.patient(d.s, id);
  const tabs: [Tab, string][] = [["overview", "Overview"]];
  if (c.can(d.role, "clinical")) tabs.push(["rx", "Prescribe"]);
  if (c.can(d.role, "money")) tabs.push(["bills", "Bills"]);
  const on = tabs.some((t) => t[0] === tab) ? tab : "overview";
  return (
    <>
      <h2 className="who">{p.name}</h2><p className="sub">{p.no}{p.age ? `, ${p.age} years` : ""}, {p.mobile}</p>
      {p.allergies.length > 0 && <p className="allergy"><Icon n="alert" size={18} />Allergic to {p.allergies.join(" and ").toLowerCase()}</p>}
      {p.guardian && <p className="sub">Guardian: {p.guardian}</p>}
      <div className="tabs" role="tablist">{tabs.map(([t, label]) => <button key={t} role="tab" aria-selected={on === t} onClick={() => setTab(t)}>{label}{on === t && <motion.i layoutId="ptab" className="under" />}</button>)}</div>
      {on === "overview" && <Overview d={d} set={set} id={id} apptId={apptId} />}
      {on === "rx" && <RxPane d={d} id={id} done={() => setTab("overview")} />}
      {on === "bills" && <BillsPane d={d} id={id} />}
    </>
  );
}
function Overview({ d, set, id, apptId }: { d: Desk; set: (p: Pick | null) => void; id: Id; apptId: Id | undefined }) {
  const a = apptId ? c.appt(d.s, apptId) : undefined;
  const st = a ? c.nextStep(a) : null;
  const live = a && (a.status === "booked" || a.status === "arrived") && a.date >= TODAY;
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(a && a.date >= TODAY ? a.date : TODAY);
  const free = moving && a ? c.freeTimes(d.s, { patient: a.patient, service: a.service, doctor: a.doctor, room: a.room, date }, a.id) : [];
  const story = c.story(d.s, id, d.role);
  return (
    <>
      {a && <section className="visit"><div className="vt"><b>{c.svc(a.service).name}</b><State a={a} /></div><p className="sub">{a.date === TODAY ? "" : `${dmy(a.date)}, `}{clock(a.start)} to {clock(a.start + a.mins)}, {c.doctorName(a.doctor)}, {c.roomName(a.room).toLowerCase()}</p>
        <div className="acts">{st && <button className="btn" onClick={() => d.act((s, r) => c.step(s, a.id, r))}>{st}</button>}{live && <><button className="btn line" aria-expanded={moving} onClick={() => setMoving(!moving)}>Move</button>{a.date === TODAY && <button className="btn line" onClick={() => d.act((s, r) => c.close(s, a.id, "noshow", r))}>No-show</button>}<button className="btn line" onClick={() => d.act((s, r) => c.close(s, a.id, "cancelled", r))}>Cancel</button></>}</div>
        {moving && live && <div className="mv"><label>Move to<select id="move-day" value={date} onChange={(e) => setDate(e.target.value)}>{Array.from({ length: 8 }, (_, i) => addDays(TODAY, i)).filter((x) => weekday(x) !== "Sunday").map((x) => <option key={x} value={x}>{dayLabel(x)}, {dmy(x)}</option>)}</select></label><div className="times">{free.map((t) => <button key={t} onClick={() => { if (d.act((s, r) => c.move(s, a.id, { date, start: t }, r))) setMoving(false); }}>{clock(t)}</button>)}</div>{free.length === 0 && <p className="sub">Nothing is free that day.</p>}</div>}</section>}
      {c.packsOf(d.s, id).map((k) => <section className="pack" key={k.id}><b>{k.name}</b><div className="cells" role="img" aria-label={`${c.left(k)} of ${k.total} sessions left`}>{Array.from({ length: k.total }, (_, i) => <span key={i}><motion.i initial={false} animate={{ scaleX: i < k.used.length ? 1 : 0 }} transition={{ duration: 0.5 }} /></span>)}</div><p className="sub">{k.used.length} used, {c.left(k)} left. Use before {dmy(k.expiry)}{daysFrom(TODAY, k.expiry) < 30 ? `, ${plural(daysFrom(TODAY, k.expiry), "day")} away` : ""}.</p></section>)}
      <div className="hd"><h3>History</h3><button className="btn small line" onClick={() => set({ kind: "book", who: id })}>Book a visit</button></div>
      <ol className="story">{story.map((m) => <motion.li layout="position" key={m.kind + m.id} className={m.kind} initial={{ opacity: 0 }} animate={{ opacity: 1 }}><time>{dmy(m.date)}</time><div><b>{m.title}</b><span>{m.detail}</span></div></motion.li>)}{story.length === 0 && <li className="sub">Nothing yet. This is a new patient.</li>}</ol>
    </>
  );
}
function RxPane({ d, id, done }: { d: Desk; id: Id; done: () => void }) {
  const p = c.patient(d.s, id);
  const last = d.s.rx.find((x) => x.patient === id);
  const [on, setOn] = useState<Id[]>([]);
  const [advice, setAdvice] = useState("");
  const [weeks, setWeeks] = useState(2);
  const [ok, setOk] = useState(false);
  const items = d.s.items.filter((i) => i.dose);
  const chosen = on.flatMap((x) => items.filter((i) => i.id === x));
  const warn = c.warnings(p, chosen);
  const change = (x: Id[]) => { setOn(x); setOk(false); };
  return (
    <>
      <div className="acts"><select id="rx-add" aria-label="Add a medicine or product" value="" onChange={(e) => { if (e.target.value) change([...on, e.target.value]); }}><option value="">Add a medicine or product</option><optgroup label="Homeopathy">{items.filter((i) => i.kind === "Medicine" && !on.includes(i.id)).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup><optgroup label="Creams and products">{items.filter((i) => i.kind === "Retail" && !on.includes(i.id)).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup></select>
        {last && <button className="btn line" onClick={() => { change(last.lines.map((l) => l.item)); setAdvice(last.advice); }}>Repeat last</button>}</div>
      <ol className="rx"><AnimatePresence initial={false}>{chosen.map((i) => <motion.li layout key={i.id} className={c.warnings(p, [i]).length ? "bad" : ""} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }}><div><b>{i.name}</b><span>{i.dose}</span></div><button aria-label={`Remove ${i.name}`} onClick={() => change(on.filter((x) => x !== i.id))}><Icon n="close" size={18} /></button></motion.li>)}</AnimatePresence>{chosen.length === 0 && <li className="sub">No lines yet.</li>}</ol>
      {warn.length > 0 && <div className="warn" role="alert">{warn.map((w) => <p key={w}>{w}</p>)}<label className="tick"><input id="rx-ok" type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />I have checked this with the patient</label></div>}
      <label>Advice<textarea id="rx-advice" rows={3} value={advice} onChange={(e) => setAdvice(e.target.value)} /></label>
      <label>See again<select id="rx-weeks" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>{[1, 2, 4, 6].map((w) => <option key={w} value={w}>In {plural(w, "week")}, {dmy(addDays(TODAY, w * 7))}</option>)}</select></label>
      <button className="btn" disabled={!on.length || (warn.length > 0 && !ok)} onClick={() => { if (d.act((s, r) => c.prescribe(s, id, on, advice, addDays(TODAY, weeks * 7), r))) done(); }}><Icon n="lock" size={18} />Finalise</button>
      <p className="sub">A final prescription is locked. A correction makes a new version.</p>
    </>
  );
}
function BillsPane({ d, id }: { d: Desk; id: Id }) {
  const bills = d.s.invoices.filter((i) => i.patient === id).sort((a, b) => c.due(b) - c.due(a) || b.id.localeCompare(a.id));
  const [open, setOpen] = useState<Id | null>(bills.find((i) => c.due(i) > 0)?.id ?? null);
  return <ul className="billlist">{bills.map((i) => <motion.li layout="position" key={i.id} className={i.cancelled ? "void" : ""}><button className="bh" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)}><span><b>{i.id}</b>{i.lines.map((l) => `${l.label}${l.qty > 1 ? ` × ${l.qty}` : ""}`).join(", ")}</span><span className="amt"><b>{inr(c.total(i))}</b>{i.cancelled ? "Cancelled" : c.due(i) > 0 ? <em>{inr(c.due(i))} due</em> : "Paid"}</span></button>
    {open === i.id && <PayForm key={c.due(i)} d={d} i={i} />}</motion.li>)}{bills.length === 0 && <li className="sub">No bills yet.</li>}</ul>;
}
function PayForm({ d, i }: { d: Desk; i: Invoice }) {
  const owe = c.due(i);
  const [text, setText] = useState(String(owe / 100));
  const [mode, setMode] = useState<Mode>("UPI");
  const [why, setWhy] = useState<string | null>(null);
  const paise = Math.round(Number(text.replace(/[,₹\s]/g, "")) * 100);
  const bad = !Number.isFinite(paise) || paise <= 0 ? "Enter an amount above ₹0." : paise > owe ? `Only ${inr(owe)} is due.` : "";
  return (
    <motion.div className="pay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      {i.payments.map((p, n) => <p key={n} className="pr"><span>{dmy(p.date)}, {p.mode}</span><b>{inr(p.paise)}</b></p>)}
      {i.cancelled && <p className="sub">Cancelled: {i.cancelled}. The number stays in the books.</p>}
      {owe > 0 && <><label>Amount now<input id={`amt-${i.id}`} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} /></label>{bad && <p className="error" role="alert">{bad}</p>}
        <div className="modes" role="group" aria-label="Paid by">{MODES.map((m) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "Bank transfer" ? "Bank" : m}</button>)}</div>
        <div className="acts"><button className="btn" disabled={Boolean(bad)} onClick={() => d.act((s, r) => c.pay(s, i.id, paise, mode, r))}>Take {bad ? "payment" : inr(paise)}</button>{c.can(d.role, "cancelInvoice") && c.paid(i) === 0 && why === null && <button className="btn line" onClick={() => setWhy("")}>Cancel bill</button>}</div>
        {why !== null && <div className="warn"><label>Why cancel it?<input id="void-why" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example, entered twice" /></label><button className="btn" disabled={!why.trim()} onClick={() => d.act((s, r) => c.cancelInvoice(s, i.id, why, r))}>Cancel {i.id}</button></div>}</>}
    </motion.div>
  );
}
function BookPane({ d, set, start }: { d: Desk; set: (p: Pick | null) => void; start: { who?: Id; doctor?: Id; date?: string; start?: number } }) {
  const [who, setWho] = useState<Id>(start.who ?? "");
  const [service, setService] = useState<Id>("consult");
  const [doctor, setDoctor] = useState<Id>(start.doctor ?? "an");
  const [date, setDate] = useState(start.date && start.date >= TODAY ? start.date : TODAY);
  const [at, setAt] = useState<number>(start.start ?? 0);
  const [fresh, setFresh] = useState<{ name: string; mobile: string } | null>(null);
  const w = { patient: who || "none", service, doctor, date };
  const free = c.freeTimes(d.s, w);
  const time = at || free[0] || 0;
  const why = time ? c.clash(d.s, { ...w, start: time }) : "Nothing is free that day.";
  const near = [...free].sort((a, b) => Math.abs(a - time) - Math.abs(b - time)).slice(0, 5).sort((a, b) => a - b);
  const slots = Array.from({ length: 36 }, (_, i) => OPEN + i * 15);
  const pack = who ? c.openPack(d.s, who, service) : undefined;
  const okNew = fresh && fresh.name.trim().length > 2 && fresh.mobile.replace(/\D/g, "").length === 10;
  return (
    <>
      <h2>Book a visit</h2>
      {fresh ? <div className="warn soft"><label>Full name<input id="new-name" value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} /></label><label>Mobile, 10 digits<input id="new-mobile" inputMode="numeric" value={fresh.mobile} onChange={(e) => setFresh({ ...fresh, mobile: e.target.value })} /></label><div className="acts"><button className="btn" disabled={!okNew} onClick={() => { const r = c.addPatient(d.s, fresh.name, fresh.mobile); d.setS(r.s); setWho(r.id); setFresh(null); }}>Add patient</button><button className="btn line" onClick={() => setFresh(null)}>Back</button></div></div>
        : <label>Patient<span className="with"><select id="book-who" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose</option>{[...d.s.patients].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}, {p.no}</option>)}</select><button className="btn line" onClick={() => setFresh({ name: "", mobile: "" })}>New</button></span></label>}
      <label>Treatment<select id="book-what" value={service} onChange={(e) => setService(e.target.value)}>{c.SERVICES.map((x) => <option key={x.id} value={x.id}>{x.name}, {x.mins} min</option>)}</select></label>
      <label>Doctor<select id="book-doc" value={doctor} onChange={(e) => setDoctor(e.target.value)}>{c.DOCTORS.map((x) => <option key={x.id} value={x.id}>{x.short}</option>)}</select></label>
      <div className="half"><label>Day<select id="book-day" value={date} onChange={(e) => setDate(e.target.value)}>{Array.from({ length: 8 }, (_, i) => addDays(TODAY, i)).filter((x) => weekday(x) !== "Sunday").map((x) => <option key={x} value={x}>{dayLabel(x)}, {dmy(x)}</option>)}</select></label>
        <label>Time<select id="book-time" value={time} onChange={(e) => setAt(Number(e.target.value))}>{slots.map((t) => <option key={t} value={t}>{clock(t)}{free.includes(t) ? "" : " (taken)"}</option>)}</select></label></div>
      <AnimatePresence mode="wait" initial={false}><motion.p key={why ?? "free"} role="status" className={why ? "check no" : "check"} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}><Icon n={why ? "alert" : "check"} size={18} />{why ?? `Free. Doctor, room${c.svc(service).machine ? " and machine" : ""} are all open until ${clock(time + c.svc(service).mins)}.`}</motion.p></AnimatePresence>
      {why && near.length > 0 && <><p className="sub">Free close to that time</p><div className="times">{near.map((t) => <button key={t} onClick={() => setAt(t)}>{clock(t)}</button>)}</div></>}
      <p className="sub">{pack ? `This uses the package. ${plural(c.left(pack), "session")} left now.` : `Price ${inr(c.svc(service).paise)}. The bill is made when the visit is finished.`}</p>
      <button className="btn" disabled={!who || Boolean(why)} onClick={() => { if (d.act((s, r) => c.book(s, { patient: who, service, doctor, date, start: time }, r))) set({ kind: "patient", id: who, appt: `n${d.s.appts.length + 1}` }); }}>{who ? "Book" : "Choose a patient first"}</button>
    </>
  );
}
function ItemPane({ d, id }: { d: Desk; id: Id }) {
  const [who, setWho] = useState<Id>("p3");
  const [qty, setQty] = useState(1);
  const i = d.s.items.find((x) => x.id === id);
  if (!i) return null;
  const next = c.nextBatch(i);
  const moves = d.s.stock.filter((m) => m.item === id);
  return (
    <>
      <h2 className="who">{i.name}</h2><p className="sub">{i.kind}, {inr(i.paise)} each. {plural(c.usable(i), i.unit)} usable. Order more at {i.reorder}.</p>
      <h3>Batches, first out on top</h3>
      <ul className="batches"><AnimatePresence initial={false}>{c.byExpiry(i).map((b) => { const dead = c.expired(b.expiry); return <motion.li layout key={b.no} className={dead ? "dead" : ""} exit={{ opacity: 0, x: 24 }}><div><b>{b.no}</b><span>{dead ? "Expired" : "Expires"} {dmy(b.expiry)}</span></div><b className="q"><Count value={b.qty} /></b>{dead ? <button className="btn small line" onClick={() => d.act((s, r) => c.bin(s, i.id, b.no, r))}>Write off</button> : <span className="tagc">{b === next ? "Goes first" : ""}</span>}</motion.li>; })}</AnimatePresence></ul>
      {i.kind === "Consumable" ? <p className="sub">Treatments use this up. Finishing a session takes it off by itself.</p> : <section className="visit"><b>Sell at the desk</b><label>Patient<select id="sell-who" value={who} onChange={(e) => setWho(e.target.value)}>{[...d.s.patients].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Quantity<input id="sell-qty" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value)) || 1))} /></label>
        {c.warnings(c.patient(d.s, who), [i]).map((w) => <p key={w} className="warn" role="alert">{w}</p>)}
        <button className="btn" onClick={() => { if (d.act((s, r) => c.sell(s, i.id, qty, who, r))) setQty(1); }}>Sell for {inr(i.paise * qty)}</button></section>}
      <h3>Stock movements</h3>
      <ul className="moves"><AnimatePresence initial={false}>{moves.map((m, n) => <motion.li layout="position" key={moves.length - n} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}><span>{m.why}, {m.batch}</span><b>{m.qty}</b></motion.li>)}</AnimatePresence>{moves.length === 0 && <li className="sub">None yet in this demo.</li>}</ul>
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
