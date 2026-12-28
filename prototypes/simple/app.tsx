import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import * as c from "../shared/clinic";
import { LATER, WORKS } from "../shared/about";
import { addDays, clock, dayLabel, daysFrom, dmy, initials, inr, NOW, plural, TODAY, weekday } from "../shared/format";
import { Icon, type IconName } from "../shared/icons";
import type { Appt, Clinic, Id, Item, Mode, User } from "../shared/types";
import { Count, usePanel } from "../shared/ui";
import { ConsentForm, FileLog, FinishForm, type Look, NewPatientForm, SignedIn } from "../shared/forms";
import { CONSENT_VISIT, EXAMPLE, type Screen, useStage } from "../shared/stage";
import { useClinic, type Desk } from "../shared/useClinic";

// SIMPLE: one person, one button. Everything else waits quietly below.

type View = "today" | "diary" | "people" | "money" | "stock";
type Panel =
  | { kind: "visit"; id: Id } | { kind: "bill"; id: Id } | { kind: "item"; id: Id } | { kind: "rx"; id: Id } | { kind: "finish"; id: Id } | { kind: "consent"; id: Id } | { kind: "about" };
interface Nav { go: (v: View, who?: Id) => void; open: (p: Panel) => void; startBooking: (who?: Id) => void }
interface Props { d: Desk; nav: Nav }
const LOOK: Look = { btn: "big", quiet: "link", pills: "seg", hint: "hint", error: "error" };

const spring = { type: "spring", stiffness: 320, damping: 32 } as const;
const MODES: Mode[] = ["UPI", "Cash", "Card", "Bank transfer"];

function App() {
  const d = useClinic();
  const [view, setView] = useState<View>("today");
  const [who, setWho] = useState<Id | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [booking, setBooking] = useState<{ who?: Id; fresh?: boolean } | null>(null);
  const [landed, setLanded] = useState<{ date: string; start: number; who: Id } | null>(null);
  const [q, setQ] = useState("");
  const top = () => window.scrollTo({ top: 0 });
  const nav: Nav = {
    go: (v, id) => { setView(v); setWho(id ?? null); setPanel(null); setBooking(null); setLanded(null); setQ(""); top(); },
    open: setPanel,
    startBooking: (id) => { setBooking(id ? { who: id } : {}); setPanel(null); setView("diary"); setWho(null); top(); },
  };
  const at: Screen = panel?.kind === "visit" ? "visit" : panel?.kind === "bill" ? "pay" : panel?.kind === "item" ? "item" : panel?.kind === "rx" ? "prescription" : panel?.kind === "finish" ? "finish" : panel?.kind === "consent" ? "consent"
    : view === "people" ? (who ? "patient" : "patients") : view === "diary" ? (booking ? (booking.fresh ? "new" : "book") : "diary") : view;
  useStage(at, d.me, (x, role) => {
    const ex = EXAMPLE[role];
    if (x === "book" || x === "new") { nav.startBooking(); if (x === "new") setBooking({ fresh: true }); return; }
    nav.go(x === "diary" || x === "money" || x === "stock" ? x : x === "patients" || x === "patient" || x === "prescription" ? "people" : x === "pay" ? "money" : x === "item" ? "stock" : "today",
      x === "patient" ? ex.patient : x === "prescription" ? ex.rx : undefined);
    if (x === "visit") setPanel({ kind: "visit", id: ex.visit });
    if (x === "finish") setPanel({ kind: "finish", id: ex.finish });
    if (x === "consent") setPanel({ kind: "consent", id: CONSENT_VISIT });
    if (x === "prescription") setPanel({ kind: "rx", id: ex.rx });
    if (x === "item") setPanel({ kind: "item", id: "thuja" });
    const bill = c.openBills(d.s).find((i) => i.patient === "p8") ?? c.openBills(d.s)[0];
    if (x === "pay" && bill) setPanel({ kind: "bill", id: bill.id });
  }, d.login);
  const tabs: [View, string, IconName][] = [["today", "Today", "today"], ["diary", "Diary", "diary"], ["people", "Patients", "people"]];
  if (c.can(d.role, "money")) tabs.push(["money", "Money", "money"]);
  if (c.can(d.role, "stock")) tabs.push(["stock", "Stock", "stock"]);
  const found = q.trim() ? c.search(d.s, q).slice(0, 6) : [];
  // Another person starts on their own Today, never on the page the last person left open.
  const changed = (_: User) => nav.go("today");

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      <p className="demo">DEMO DATA. The clock is fixed at {clock(NOW)}, {dmy(TODAY)}. <button onClick={() => setPanel({ kind: "about" })}>What works here</button></p>
      <header>
        <strong className="brand">The Skin Studio</strong>
        <div className="find" data-part="Search">
          <Icon n="search" />
          <input id="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a patient" aria-label="Find a patient by name, mobile or ID" autoComplete="off" />
          <AnimatePresence>
            {q.trim() && (
              <motion.ul className="found" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                {found.map((p) => <li key={p.id}><button onClick={() => nav.go("people", p.id)}><b>{p.name}</b><span>{p.mobile}</span></button></li>)}
                {found.length === 0 && <li className="none">No patient matches “{q}”.</li>}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        <SignedIn d={d} onChange={changed} />
      </header>

      <AnimatePresence mode="wait" initial={false}>
        <motion.main key={`${d.me.id}${view}${who ?? ""}${booking ? "b" : ""}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }}>
          {view === "today" && <Today d={d} nav={nav} />}
          {view === "diary" && (booking ? <Booking d={d} nav={nav} first={booking.who} start={booking.fresh ?? false} onFresh={(x) => setBooking((b) => (b ? { ...b, fresh: x } : b))} done={(x) => { setLanded(x); setBooking(null); }} /> : <Diary d={d} nav={nav} landed={landed} />)}
          {view === "people" && (who ? <Person d={d} nav={nav} id={who} /> : <People d={d} nav={nav} />)}
          {view === "money" && <Money d={d} nav={nav} />}
          {view === "stock" && <Stock d={d} nav={nav} />}
        </motion.main>
      </AnimatePresence>

      <nav className="dock" data-part="Dock" aria-label="Main">
        {tabs.map(([v, label, icon]) => (
          <button key={v} aria-current={view === v ? "page" : undefined} onClick={() => nav.go(v)}>
            {view === v && <motion.i layoutId="dock" className="blob" />}
            <Icon n={icon} /><span>{label}</span>
          </button>
        ))}
      </nav>

      <AnimatePresence>
        {panel && (
          <Sheet key={panel.kind} close={() => setPanel(null)}>
            {panel.kind === "visit" && <VisitSheet d={d} nav={nav} id={panel.id} close={() => setPanel(null)} />}
            {panel.kind === "bill" && <PaySheet d={d} id={panel.id} close={() => setPanel(null)} />}
            {panel.kind === "item" && <ItemSheet d={d} id={panel.id} close={() => setPanel(null)} />}
            {panel.kind === "rx" && <RxSheet d={d} id={panel.id} close={() => setPanel(null)} />}
            {panel.kind === "finish" && <FinishForm d={d} id={panel.id} look={LOOK} done={() => setPanel(null)} />}
            {panel.kind === "consent" && <ConsentForm d={d} id={panel.id} look={LOOK} done={() => setPanel(null)} />}
            {panel.kind === "about" && (
              <div className="about">
                <h2>What works here</h2>
                <ul>{WORKS.map((w) => <li key={w}><Icon n="check" size={18} />{w}</li>)}</ul>
                <p>{LATER}</p>
                <button className="big quiet" onClick={() => { d.reset(); nav.go("today"); }}>Start the demo again</button>
              </div>
            )}
          </Sheet>
        )}
      </AnimatePresence>
      <Toast d={d} />
    </MotionConfig>
  );
}

function Toast({ d }: { d: Desk }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence mode="popLayout">
        {d.note && (
          <motion.div key={d.note.id} className={d.note.bad ? "toast bad" : "toast"} initial={{ opacity: 0, y: -40, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -20 }}>
            <Icon n={d.note.bad ? "alert" : "check"} /><span>{d.note.say}</span>
            {d.note.undo ? <button onClick={d.undo}>Undo</button> : <button onClick={d.hush}>OK</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
function Sheet({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = usePanel(close);
  return (
    <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.target === e.currentTarget && close()}>
      <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" className="sheet" initial={{ y: "60%" }} animate={{ y: 0 }} exit={{ y: "100%" }}>
        <button className="x" onClick={close} aria-label="Close"><Icon n="close" /></button>
        {children}
      </motion.div>
    </motion.div>
  );
}
function Allergy({ s, id }: { s: Clinic; id: Id }) {
  const a = c.patient(s, id).allergies;
  return a.length ? <span className="allergy"><Icon n="alert" size={18} />Allergic to {a.join(" and ").toLowerCase()}</span> : null;
}

// ---------- today: one thing next ----------
function Today({ d, nav }: Props) {
  const { s, role, me } = d;
  const [picked, setPicked] = useState<string | null>(null);
  const list = c.turns(s, me);
  const key = (t: c.Turn) => (t.kind === "visit" ? t.appt.id : t.invoice.id);
  const now = list.find((t) => key(t) === picked) ?? list[0];
  const after = list.filter((t) => t !== now).slice(0, 5);
  const g = c.glance(s);
  const follow = s.follows.filter((f) => !f.done && f.date <= TODAY);
  const stock = s.items.filter((i) => c.flags(i).some((f) => f !== "soon"));

  const act = (t: c.Turn) => {
    if (t.kind === "bill") { nav.open({ kind: "bill", id: t.invoice.id }); return; }
    const a = t.appt, next = c.nextStep(s, a, me);
    if (next?.ask) { nav.open({ kind: next.ask, id: a.id }); return; }
    if (d.act((x, r) => c.step(x, a.id, r))) setPicked(null);
  };
  const line = (t: c.Turn): string => (t.kind === "bill" ? `To pay ${inr(c.due(t.invoice))}` : t.appt.status === "booked" ? clock(t.appt.start) : c.STATUS[t.appt.status]);

  return (
    <>
      <section className="now">
        <div className="stage" data-part="Now">
          <AnimatePresence mode="popLayout" initial={false}>
            {now ? <NowCard key={key(now) + (now.kind === "visit" ? now.appt.status : "")} t={now} s={s} me={me} act={() => act(now)} open={() => now.kind === "visit" ? nav.open({ kind: "visit", id: now.appt.id }) : nav.go("people", now.invoice.patient)} />
              : <motion.div key="none" className="card-now" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><h1>All done for today</h1><p className="what">{g.seen} people seen. {c.can(role, "money") && `${inr(g.collected)} collected.`}</p></motion.div>}
          </AnimatePresence>
        </div>
        <div className="after" data-part="After this">
          <h2>After this</h2>
          <ul>
            <AnimatePresence mode="popLayout" initial={false}>
              {after.map((t) => (
                <motion.li layout key={key(t)} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60 }}>
                  <button onClick={() => { setPicked(key(t)); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    <span className="face">{initials(c.patient(s, t.kind === "visit" ? t.appt.patient : t.invoice.patient).name)}</span>
                    <b>{c.patient(s, t.kind === "visit" ? t.appt.patient : t.invoice.patient).name}</b>
                    <span>{line(t)}</span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      </section>
      <section className="rest" data-part="Day facts">
        <div className="fact">
          <h3>Seen today</h3><p className="num"><Count value={g.seen} /> <small>of {g.expected}</small></p>
          <div className="bar"><motion.i animate={{ width: `${(g.seen / Math.max(1, g.expected)) * 100}%` }} /></div>
        </div>
        {c.can(role, "money") && <button className="fact" onClick={() => nav.go("money")}><h3>Still to collect</h3><p className="num"><Count value={g.dues} money /></p><span>{plural(c.openBills(s).length, "open bill")}<Icon n="next" size={18} /></span></button>}
        {c.can(role, "stock") && <button className="fact" onClick={() => nav.go("stock")}><h3>Stock to fix</h3><p className="num"><Count value={stock.length} /></p><span>{stock.map((i) => i.name).slice(0, 2).join(", ")}<Icon n="next" size={18} /></span></button>}
      </section>
      {follow.length > 0 && (
        <section className="list" data-part="Calls">
          <h2>Call these people today</h2>
          <ul>
            <AnimatePresence initial={false}>
              {follow.map((f) => (
                <motion.li layout key={f.id} className="row" exit={{ opacity: 0, x: 80 }}>
                  <button className="main" onClick={() => nav.go("people", f.patient)}><b>{c.patient(s, f.patient).name}</b><span>{f.why}</span></button>
                  <span className="phone">{c.patient(s, f.patient).mobile}</span>
                  <button className="pill" onClick={() => d.act((x, r) => c.tick(x, f.id, r))}><Icon n="check" size={18} />Called</button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      )}
    </>
  );
}
function NowCard({ t, s, me, act, open }: { t: c.Turn; s: Clinic; me: User; act: () => void; open: () => void }) {
  const pid = t.kind === "visit" ? t.appt.patient : t.invoice.patient;
  const p = c.patient(s, pid);
  const a = t.kind === "visit" ? t.appt : null;
  const pack = a?.pack ? s.packs.find((k) => k.id === a.pack) : undefined;
  const where = !a ? "At the desk, ready to pay"
    : a.status === "inroom" ? `In the ${c.roomName(a.room).toLowerCase()} with ${c.doctorName(a.doctor)}`
    : a.status === "arrived" ? `Waiting for ${c.doctorName(a.doctor)}` : `Expected at ${clock(a.start)} for ${c.doctorName(a.doctor)}`;
  const word = t.kind === "bill" ? `Take ${inr(c.due(t.invoice))}` : c.nextStep(s, t.appt, me)?.word;
  return (
    <motion.div className="card-now" initial={{ opacity: 0, x: 90, rotate: 1.5 }} animate={{ opacity: 1, x: 0, rotate: 0 }} exit={{ opacity: 0, x: -140, rotate: -3 }}>
      <p className="where">{where}</p>
      <h1>{p.name}</h1>
      <p className="what">{a ? c.svc(a.service).name : t.kind === "bill" ? t.invoice.lines.map((l) => l.label).join(", ") : ""}</p>
      <div className="tags"><Allergy s={s} id={pid} />{pack && <Beads k={pack} />}</div>
      <div className="acts">{word && <motion.button whileTap={{ scale: 0.96 }} className="big" onClick={act}>{word}</motion.button>}<button className="link" onClick={open}>{a ? "Other options" : "Open patient"}</button></div>
    </motion.div>
  );
}
function Beads({ k }: { k: { total: number; used: Id[] } }) {
  const l = k.total - k.used.length;
  return (
    <span className="beads" role="img" aria-label={`${l} of ${k.total} sessions left`}>
      {Array.from({ length: k.total }, (_, i) => <motion.i key={i} animate={{ scale: i < l ? 1 : 0.55, opacity: i < l ? 1 : 0.35 }} />)}
      <b>{plural(l, "session")} left</b>
    </span>
  );
}

// ---------- diary and booking ----------
function Diary({ d, nav, landed }: Props & { landed: { date: string; start: number; who: Id } | null }) {
  const [date, setDate] = useState(landed?.date ?? TODAY);
  const isNew = (a: Appt) => landed !== null && a.date === landed.date && a.start === landed.start && a.patient === landed.who;
  useEffect(() => { document.querySelector(".row.new")?.scrollIntoView({ block: "center" }); }, []);
  const [by, setBy] = useState("all");
  const days = Array.from({ length: 11 }, (_, i) => addDays(TODAY, i - 3)).filter((x) => weekday(x) !== "Sunday");
  const list = c.day(d.s, date).filter((a) => by === "all" || a.doctor === by || a.room === by || a.machine === by);
  return (
    <section className="list wide">
      <div className="head"><h1>Diary</h1><button className="big" onClick={() => nav.startBooking()}><Icon n="plus" />Book a visit</button></div>
      <div className="days" role="group" aria-label="Day" data-part="Days">
        {days.map((x) => <button key={x} aria-pressed={x === date} onClick={() => setDate(x)}>{x === date && <motion.i layoutId="day" className="blob" />}<span>{x === TODAY ? "Today" : weekday(x).slice(0, 3)}</span><b>{x.slice(8)}</b></button>)}
      </div>
      <label className="show">Show <select id="by" value={by} onChange={(e) => setBy(e.target.value)}>
        <option value="all">everyone</option>
        <optgroup label="Doctor">{d.doctors.map((x) => <option key={x.id} value={x.id}>{x.short}</option>)}</optgroup>
        <optgroup label="Room">{d.rooms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
        {d.role !== "tenant" && <optgroup label="Machine">{c.MACHINES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
      </select></label>
      <ul key={date + by}>
        {list.map((a, i) => (
          <motion.li key={a.id} className={`row ${a.status} ${isNew(a) ? "new" : ""}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i * 0.025, 0.3) }}>
            <button className="main" onClick={() => nav.open({ kind: "visit", id: a.id })}>
              <time>{clock(a.start)}</time><b>{c.patient(d.s, a.patient).name}</b><span>{c.svc(a.service).name} with {c.doctorName(a.doctor)}</span>
            </button>
            <span className={`state ${a.status}`}>{c.STATUS[a.status]}</span>
          </motion.li>
        ))}
        {list.length === 0 && <li className="empty">Nobody is booked here on {dmy(date)}.</li>}
      </ul>
    </section>
  );
}
function Booking({ d, nav, first, start, onFresh, done }: Props & { first?: Id | undefined; start: boolean; onFresh: (x: boolean) => void; done: (x: { date: string; start: number; who: Id }) => void }) {
  const [who, setWho] = useState<Id | null>(first ?? null);
  const [what, setWhat] = useState<Id | null>(null);
  const [date, setDate] = useState(TODAY);
  const [slot, setSlot] = useState<{ doctor: Id; start: number } | null>(null);
  const [q, setQ] = useState("");
  const fresh = start;
  const ask = !who ? "who" : !what ? "what" : "when";
  const p = who ? c.patient(d.s, who) : null;
  const free = useMemo(() => (who && what ? d.doctors.map((x) => ({ doc: x, times: d.free({ patient: who, service: what, doctor: x.id, date }) })).filter((x) => x.times.length) : []), [d.s, who, what, date]);
  const days = Array.from({ length: 9 }, (_, i) => addDays(TODAY, i)).filter((x) => weekday(x) !== "Sunday").slice(0, 7);
  const confirm = () => {
    if (who && what && slot && d.act((s, r) => c.book(s, { patient: who, service: what, date, ...slot }, r))) done({ date, start: slot.start, who });
  };
  return (
    <section className="booking">
      <p className="sentence" data-part="Booking sentence" aria-live="polite">
        Book {p ? <motion.button layoutId="s-who" onClick={() => { setWho(null); setSlot(null); }}>{p.name}</motion.button> : <i>someone</i>} for {what ? <motion.button layoutId={`s-${what}`} onClick={() => { setWhat(null); setSlot(null); }}>{c.svc(what).name.toLowerCase().replace("nd yag", "ND YAG").replace("hifu", "HIFU").replace("prp", "PRP")}</motion.button> : <i>a treatment</i>} {slot ? <motion.button layoutId="s-when" onClick={() => setSlot(null)}>{date === TODAY ? "today" : dmy(date)} at {clock(slot.start)}</motion.button> : <i>at a free time</i>}
      </p>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={ask} className="ask" initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60, transition: { duration: 0.14 } }}>
          {ask === "who" && <>
            <h1>Who is it for?</h1>
            {!fresh ? <>
              <input id="book-who" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name or mobile" aria-label="Type a name or mobile" autoComplete="off" />
              <div className="chips">{c.search(d.s, q).slice(0, 8).map((x) => <button key={x.id} onClick={() => setWho(x.id)}><b>{x.name}</b><span>{x.mobile}</span></button>)}
                <button className="new" onClick={() => onFresh(true)}><Icon n="plus" /><b>New person</b></button></div>
            </> : <NewPatientForm d={d} name={/\d/.test(q) ? "" : q} look={LOOK} back={() => onFresh(false)} done={(id) => { setWho(id); onFresh(false); }} />}
          </>}
          {ask === "what" && <>
            <h1>What do they need?</h1>
            <div className="chips two">{c.SERVICES.filter((x) => d.doctors.some((y) => y.does.includes(x.id) && (y.id === c.TENANT) === Boolean(p && c.tenantPatient(p)))).map((x) => { const k = who ? c.openPack(d.s, who, x.id) : undefined; return <motion.button layoutId={`s-${x.id}`} key={x.id} onClick={() => setWhat(x.id)}><b>{x.name}</b><span>{k ? `In package, ${c.spare(d.s, k)} to book` : `${x.mins} min${c.can(d.role, "money") ? `, ${inr(x.paise)}` : ""}`}</span></motion.button>; })}</div>
          </>}
          {ask === "when" && <>
            <h1>When?</h1>
            <p className="hint">Only doctors who do this treatment, at times when the doctor, room and machine are all free.</p>
            <div className="days">{days.map((x) => <button key={x} aria-pressed={x === date} onClick={() => { setDate(x); setSlot(null); }}>{x === date && <motion.i layoutId="bday" className="blob" />}<span>{x === TODAY ? "Today" : weekday(x).slice(0, 3)}</span><b>{x.slice(8)}</b></button>)}</div>
            {free.map((f) => <div className="times" key={f.doc.id + date}><h2>{f.doc.short}</h2><div>{f.times.filter((_, i) => i % 2 === 0 || f.times.length < 12).map((t) => <button key={t} aria-pressed={slot?.doctor === f.doc.id && slot.start === t} onClick={() => setSlot({ doctor: f.doc.id, start: t })}>{clock(t)}</button>)}</div></div>)}
            {free.length === 0 && <p className="empty">Nothing is free on {dmy(date)}. Try another day.</p>}
          </>}
        </motion.div>
      </AnimatePresence>
      <div className="acts foot">
        <AnimatePresence>{slot && <motion.button className="big" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} onClick={confirm}>Book it</motion.button>}</AnimatePresence>
        <button className="link" onClick={() => nav.go("diary")}>Stop booking</button>
      </div>
    </section>
  );
}
function VisitSheet({ d, nav, id, close }: Props & { id: Id; close: () => void }) {
  const a = c.appt(d.s, id);
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(TODAY);
  if (!a) return null;
  const p = c.patient(d.s, a.patient);
  const open = a.status === "booked" || a.status === "arrived";
  const st = c.nextStep(d.s, a, d.me);
  const free = moving ? d.free({ patient: a.patient, service: a.service, doctor: a.doctor, room: a.room, date }, a.id) : [];
  const days = Array.from({ length: 6 }, (_, i) => addDays(TODAY, i)).filter((x) => weekday(x) !== "Sunday");
  return (
    <>
      <p className="where">{dayLabel(a.date)}, {clock(a.start)} to {clock(a.start + a.mins)}</p>
      <h2>{p.name}</h2>
      <p className="what">{c.svc(a.service).name} with {c.doctorName(a.doctor)}, {c.roomName(a.room).toLowerCase()}</p>
      <div className="tags"><Allergy s={d.s} id={p.id} /><span className={`state ${a.status}`}>{c.STATUS[a.status]}</span></div>
      {moving ? <>
        <div className="days">{days.map((x) => <button key={x} aria-pressed={x === date} onClick={() => setDate(x)}>{x === date && <motion.i layoutId="mday" className="blob" />}<span>{x === TODAY ? "Today" : weekday(x).slice(0, 3)}</span><b>{x.slice(8)}</b></button>)}</div>
        <div className="times"><div>{free.map((t) => <button key={t} onClick={() => { if (d.act((s, r) => c.move(s, a.id, { date, start: t }, r))) close(); }}>{clock(t)}</button>)}</div></div>
        {free.length === 0 && <p className="empty">Nothing is free that day.</p>}
      </> : <div className="stack">
        {st && <button className="big" onClick={() => { if (st.ask) nav.open({ kind: st.ask, id: a.id }); else if (d.act((s, r) => c.step(s, a.id, r))) close(); }}>{st.word}</button>}
        {!st && a.status === "arrived" && a.date === TODAY && <p className="hint">{c.doctorName(a.doctor)} starts this visit.</p>}
        {!st && a.status === "inroom" && <p className="hint">{c.doctorName(a.doctor)} finishes this visit.</p>}
        {open && a.date >= TODAY && <button className="big quiet" onClick={() => setMoving(true)}>Move to another time</button>}
        <button className="big quiet" onClick={() => nav.go("people", p.id)}>Open patient</button>
        {a.status === "booked" && c.late(a) && <button className="link" onClick={() => { if (d.act((s, r) => c.close(s, a.id, "noshow", r))) close(); }}>Did not come</button>}
        {open && a.date >= TODAY && <button className="link" onClick={() => { if (d.act((s, r) => c.close(s, a.id, "cancelled", r))) close(); }}>Cancel the visit</button>}
      </div>}
    </>
  );
}

// ---------- patients ----------
function People({ d, nav }: Props) {
  const list = [...d.s.patients].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section className="list wide"><div className="head"><h1>Patients</h1><span className="tally">{list.length} people</span></div>
      <ul className="grid">{list.map((p) => { const due = c.can(d.role, "money") ? c.dueOf(d.s, p.id) : 0; return (
        <li key={p.id} className="row"><button className="main" onClick={() => nav.go("people", p.id)}><span className="face">{initials(p.name)}</span><b>{p.name}</b><span>{p.concern || p.mobile}</span></button>{due > 0 && <span className="state arrived">{inr(due)} due</span>}</li>); })}</ul>
    </section>
  );
}
function Person({ d, nav, id }: Props & { id: Id }) {
  const p = c.patient(d.s, id);
  const due = c.dueOf(d.s, id);
  const bill = c.openBills(d.s).find((i) => i.patient === id);
  const money = c.can(d.role, "money");
  const story = c.story(d.s, id, d.me);
  return (
    <section className="person">
      <button className="link back" onClick={() => nav.go("people")}><Icon n="back" size={18} />All patients</button>
      <div className="who"><motion.span className="face xl" initial={{ scale: 0.4 }} animate={{ scale: 1 }}>{initials(p.name)}</motion.span><div><h1>{p.name}</h1><p>{p.age ? `${p.age} years, ` : ""}{p.no}, {p.mobile}</p></div></div>
      <div className="tags"><Allergy s={d.s} id={id} />{p.guardian && <span className="tag">Guardian: {p.guardian}</span>}{p.concern && <span className="tag">{p.concern}</span>}{c.tenantPatient(p) && d.role !== "tenant" && <span className="tag">Patient of {c.doctorName(c.TENANT)}</span>}</div>
      <div className="acts">
        {c.writes(d.me, p) && <button className="big" onClick={() => nav.open({ kind: "rx", id })}>Write a prescription</button>}
        <button className="big quiet" onClick={() => nav.startBooking(id)}>Book a visit</button>
        {money && bill && <button className="big quiet" onClick={() => nav.open({ kind: "bill", id: bill.id })}>Take {inr(due)}</button>}
      </div>
      {c.packsOf(d.s, id).map((k) => <div className="pack" key={k.id} data-part="Package"><h3>{k.name}</h3><Beads k={k} /><p>Use before {dmy(k.expiry)}{daysFrom(TODAY, k.expiry) < 30 ? `, ${plural(daysFrom(TODAY, k.expiry), "day")} away` : ""}</p></div>)}
      <h2>Story so far</h2>
      <ol className="story" data-part="Story">{story.map((m, i) => <motion.li key={m.kind + m.id} className={m.kind} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: Math.min(i * 0.04, 0.4) }}><time>{dmy(m.date)}</time><b>{m.title}</b><span>{m.detail}</span></motion.li>)}{story.length === 0 && <li className="empty">Nothing yet. This is a new patient.</li>}</ol>
      <FileLog d={d} id={id} />
    </section>
  );
}
function RxSheet({ d, id, close }: { d: Desk; id: Id; close: () => void }) {
  const p = c.patient(d.s, id);
  const last = d.s.rx.find((x) => x.patient === id);
  const [on, setOn] = useState<Id[]>([]);
  const [advice, setAdvice] = useState("");
  const [weeks, setWeeks] = useState(2);
  const [okd, setOkd] = useState(false);
  const items = d.s.items.filter((i) => i.dose && c.mayPrescribe(d.me, i));
  const chosen = on.flatMap((x) => items.filter((i) => i.id === x));
  const warn = c.warnings(p, chosen);
  const flip = (x: Id) => { setOkd(false); setOn((o) => (o.includes(x) ? o.filter((y) => y !== x) : [...o, x])); };
  const group = (kind: Item["kind"], title: string) => <><h3>{title}</h3><div className="chips">{items.filter((i) => i.kind === kind).map((i) => <button key={i.id} aria-pressed={on.includes(i.id)} onClick={() => flip(i.id)}><b>{i.name}</b></button>)}</div></>;
  return (
    <>
      <p className="where">Prescription</p><h2>{p.name}</h2>
      <div className="tags"><Allergy s={d.s} id={id} /></div>
      {last && on.length === 0 && last.lines.some((l) => items.some((i) => i.id === l.item)) && <button className="big quiet" onClick={() => { setOn(last.lines.map((l) => l.item)); setAdvice(last.advice); }}>Repeat the last one: {last.lines.map((l) => l.name).join(", ")}</button>}
      {items.some((i) => i.kind === "Medicine") ? group("Medicine", "Homeopathy") : <p className="hint">Homeopathic medicines need a registered homeopath.</p>}{group("Retail", "Creams and products")}
      <ul className="lines"><AnimatePresence initial={false}>{chosen.map((i) => <motion.li layout key={i.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}><b>{i.name}</b><span>{i.dose}</span></motion.li>)}</AnimatePresence></ul>
      {warn.length > 0 && <motion.div className="warn" role="alert" initial={{ scale: 0.95 }} animate={{ scale: [0.95, 1.03, 1] }}>{warn.map((w) => <p key={w}>{w}</p>)}<label className="tick"><input id="rx-ok" type="checkbox" checked={okd} onChange={(e) => setOkd(e.target.checked)} />I have checked this with the patient</label></motion.div>}
      <label>Advice<textarea id="rx-advice" rows={2} value={advice} onChange={(e) => setAdvice(e.target.value)} /></label>
      <div className="seg" role="group" aria-label="See again in">{[1, 2, 4].map((w) => <button key={w} aria-pressed={weeks === w} onClick={() => setWeeks(w)}>{plural(w, "week")}</button>)}</div>
      <p className="hint">See again on {dmy(addDays(TODAY, weeks * 7))}. Once final, it is locked. A correction makes a new version.</p>
      <p className="hint">Signed by {c.signature(d.me.id)}</p>
      <button className="big" disabled={on.length === 0 || (warn.length > 0 && !okd)} onClick={() => { if (d.act((s, r) => c.prescribe(s, id, on, advice, addDays(TODAY, weeks * 7), r, okd))) close(); }}>Make it final</button>
    </>
  );
}

// ---------- money ----------
function Money({ d, nav }: Props) {
  const g = c.glance(d.s);
  const list = c.openBills(d.s);
  const late = (n: number) => (n === 0 ? "Today" : n <= 7 ? `${plural(n, "day")} old` : `${n} days old`);
  const best = Math.max(1, ...Object.values(g.modes));
  return (
    <>
      <section className="till" data-part="Closing">
        <div><h1>Collected today</h1><p className="huge"><Count value={g.collected} money /></p><p>of {inr(g.billed)} billed today</p></div>
        <ul>{MODES.map((m) => <li key={m}><span>{m}</span><div className="bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(g.modes[m] / best) * 100}%` }} /></div><b>{inr(g.modes[m])}</b></li>)}</ul>
      </section>
      <section className="list wide" data-part="Dues"><h2>People who still owe <Count value={g.dues} money /></h2>
        <ul><AnimatePresence initial={false}>{list.map((i) => <motion.li layout key={i.id} className="row" exit={{ opacity: 0, x: 80 }}>
          <button className="main" onClick={() => nav.open({ kind: "bill", id: i.id })}><b>{c.patient(d.s, i.patient).name}</b><span>{i.lines.map((l) => l.label).join(", ")}. {late(c.age(i))}</span></button>
          <button className="pill" onClick={() => nav.open({ kind: "bill", id: i.id })}>Take {inr(c.due(i))}</button></motion.li>)}</AnimatePresence></ul>
      </section>
    </>
  );
}
function PaySheet({ d, id, close }: { d: Desk; id: Id; close: () => void }) {
  const i = d.s.invoices.find((x) => x.id === id);
  const owe = i ? c.due(i) : 0;
  const [text, setText] = useState(String(owe / 100));
  const [mode, setMode] = useState<Mode>("UPI");
  const [paidOk, setPaidOk] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [why, setWhy] = useState("");
  if (!i) return null;
  const paise = Math.round(Number(text.replace(/[,₹\s]/g, "")) * 100);
  const bad = !Number.isFinite(paise) || paise <= 0 ? "Enter an amount above ₹0." : paise > owe ? `Only ${inr(owe)} is due.` : "";
  if (paidOk) return <div className="received"><motion.svg viewBox="0 0 80 80" width="120" height="120" aria-hidden="true"><motion.circle cx="40" cy="40" r="36" initial={{ scale: 0 }} animate={{ scale: 1 }} /><motion.path d="M24 41 36 53 57 29" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.2, duration: 0.4 }} /></motion.svg><h2>Payment received</h2><p>{owe > 0 ? `${inr(owe)} is still due on ${i.id}.` : `${i.id} is fully paid.`}</p><button className="big" onClick={close}>Done</button></div>;
  const owner = c.can(d.role, "cancelInvoice") && c.paid(i) === 0;
  return (
    <>
      <p className="where">{i.id}, {dmy(i.date)}</p><h2>{c.patient(d.s, i.patient).name}</h2>
      <ul className="lines">{i.lines.map((l) => <li key={l.label}><b>{l.label}{l.qty > 1 ? ` × ${l.qty}` : ""}</b><span>{inr(l.paise * l.qty)}</span></li>)}{c.paid(i) > 0 && <li><b>Already paid</b><span>{inr(c.paid(i))}</span></li>}</ul>
      <label className="amount">Amount now<span>₹<input id="pay-amount" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} /></span></label>
      {bad && <p className="error" role="alert">{bad}</p>}
      <div className="seg"><button aria-pressed={paise === owe} onClick={() => setText(String(owe / 100))}>All {inr(owe)}</button><button aria-pressed={paise === Math.round(owe / 200) * 100} onClick={() => setText(String(Math.round(owe / 200)))}>Half</button></div>
      <div className="seg" role="group" aria-label="Paid by">{MODES.map((m) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "Bank transfer" ? "Bank" : m}</button>)}</div>
      <button className="big" disabled={Boolean(bad)} onClick={() => { if (d.act((s, r) => c.pay(s, id, paise, mode, r))) setPaidOk(true); }}>Take {bad ? "payment" : inr(paise)}</button>
      {owner && !voiding && <button className="link" onClick={() => setVoiding(true)}>Cancel this bill</button>}
      {voiding && <div className="warn"><label>Why cancel it?<input id="void-why" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example, entered twice" /></label><button className="big quiet" disabled={!why.trim()} onClick={() => { if (d.act((s, r) => c.cancelInvoice(s, id, why, r))) close(); }}>Cancel {i.id}</button></div>}
    </>
  );
}

// ---------- stock ----------
function Stock({ d, nav }: Props) {
  const fix = d.s.items.filter((i) => c.flags(i).length > 0);
  const fine = d.s.items.filter((i) => c.flags(i).length === 0);
  const row = (i: Item) => (
    <motion.li layout key={i.id} className="row"><button className="main" onClick={() => nav.open({ kind: "item", id: i.id })}><b>{i.name}</b><span>{plural(c.usable(i), i.unit)} you can use</span></button>
      <span className="flags">{c.flags(i).map((f) => <span key={f} className={`state ${f}`}>{c.FLAG_NAME[f]}</span>)}</span></motion.li>);
  return <section className="list wide"><h1>Stock</h1><h2>Look at these</h2><ul>{fix.map(row)}</ul><h2>All good</h2><ul>{fine.map(row)}</ul></section>;
}
function ItemSheet({ d, id, close }: { d: Desk; id: Id; close: () => void }) {
  const [who, setWho] = useState<Id>("");
  const [sure, setSure] = useState("");
  const [qty, setQty] = useState(1);
  const i = d.s.items.find((x) => x.id === id);
  if (!i) return null;
  const next = c.nextBatch(i);
  const sellable = i.kind !== "Consumable";
  const warn = who ? d.warn(i.id, who) : null;
  return (
    <>
      <p className="where">{i.kind}, {inr(i.paise)} each</p><h2>{i.name}</h2>
      <p className="what">{plural(c.usable(i), i.unit)} you can use. Order more at {i.reorder}.</p>
      <ul className="batches" data-part="Batches"><AnimatePresence initial={false}>{c.byExpiry(i).map((b) => { const dead = c.expired(b.expiry); return (
        <motion.li layout key={b.no} className={dead ? "dead" : b === next ? "next" : ""} exit={{ opacity: 0, x: 80 }}><b>Batch {b.no}</b><span>{dead ? "Expired" : "Expires"} {dmy(b.expiry)}</span><span className="q"><Count value={b.qty} /> left</span>{dead ? (c.can(d.role, "adjust") ? <button className="pill" onClick={() => { if (sure !== b.no) setSure(b.no); else d.act((s, r) => c.bin(s, i.id, b.no, r)); }}>{sure === b.no ? `Yes, write off ${b.qty}` : "Write off"}</button> : <em>Owner writes this off</em>) : b === next && sellable ? <em>Goes first</em> : null}</motion.li>); })}</AnimatePresence></ul>
      {sellable ? <div className="stack">
        <label>Sell to<select id="sell-who" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose a patient</option>{d.buyers(i.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        {i.kind === "Medicine" && <p className="hint">Only people with a prescription for this from the last 90 days.</p>}
        <div className="qty"><button aria-label="One fewer" disabled={qty < 2} onClick={() => setQty(qty - 1)}>−</button><output>{qty}</output><button aria-label="One more" onClick={() => setQty(qty + 1)}>+</button></div>
        {warn && <p className="warn" role="alert">{warn}</p>}
        <button className="big" disabled={!who || Boolean(warn && !c.can(d.role, "clinical"))} onClick={() => { if (d.act((s, r) => c.sell(s, i.id, qty, who, r))) close(); }}>Sell for {inr(i.paise * qty)}</button>
      </div> : <p className="hint">This is used up by treatments. Finishing a session takes it off by itself.</p>}
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
