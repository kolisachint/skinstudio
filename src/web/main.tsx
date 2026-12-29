import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { type ReactNode, type Ref, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Right } from "../core/access";
import { clock, dmy } from "../core/kit";
import { type App as Shared, AppContext, forget, line, type Me, type Note, type Panel, type Refused, replay, useApp, useGet, useNow } from "./client";
import { called, Drawer, Face, springy, useNarrow } from "./bits";
import { Icon, type IconName } from "./icons";
import { Door, type State, theme, You } from "./sign";
import { Floor, ToDo } from "./floor";
import { Block, Book, River } from "./diary";
import { Asked, Next, Refuse, SendOver, Visit } from "./care";
import { Confirm, Desk, Late, Outcome, ToMove, Unfinished } from "./desk";
import { Ask, Asks, Help } from "./asks";
import { AddPhoto, Compare, Consent, Notice, PatientForm, People, Person, Rx, RxView, Session } from "./people";
import { Advance, BillPanel, CloseDay, Join, PackPanel, PackSell, Sell, Till } from "./money";
import { ItemEdit, ItemPanel, Shelf, StockIn } from "./stock";
import { Links } from "./links";
import { framed } from "./view";
import { CallPanel, Convert, Expense, LeadPanel, Message, More, Refer, SendMany } from "./more";
import { MemberPlanPanel, PlanPanel, ServicePanel, TemplatePanel, TextPanel, UserPanel } from "./admin";

// The frame around every screen: the rail, the search, the panel on the side and the messages on top.

const TABS: [string, string, IconName, (can: (r: Right) => boolean) => boolean][] = [
  ["floor", "Today", "today", () => true], ["time", "Diary", "diary", (can) => can("patients")], ["people", "Patients", "people", (can) => can("patients")], ["money", "Money", "money", (can) => can("money")], ["stock", "Stock", "stock", (can) => can("stock")], ["more", "More", "more", (can) => can("follow")],
];
function Root() {
  const [s, setS] = useState<State | null>(null), [lost, setLost] = useState(""), [why, setWhy] = useState("");
  const ask = useCallback(() => { line.send("/api/state", {}).then((v) => { setS(v as State); setLost(""); }, (e: Refused) => { setLost(e.message); setTimeout(ask, 4000); }); }, []);
  useEffect(ask, [ask]);
  if (!s) return <div className="sign"><p className="hush" role="status">{lost || "One moment…"}</p></div>;
  // Whoever asked the device for less motion gets that at the door too.
  return <MotionConfig reducedMotion="user">{s.me ? <Shell leave={(say) => { forget(); replay(); setWhy(say); setS({ ...s, me: false }); ask(); }} /> : <Door key={why} s={s} why={why} done={() => { forget(); replay(); setWhy(""); ask(); }} />}</MotionConfig>;
}
/** An address can name one thing: #visit-12, #patient-3, #bill-INV-0201, #enquiry-7 or #enquiry-latest. It opens after signing in. */
function named(at: string): { view: string; panel: Panel | null } {
  const [, kind, id = ""] = /^(visit|patient|bill|enquiry)-([\w-]+)$/.exec(at) ?? [], n = Number(id);
  if (kind === "bill") return { view: "money", panel: { kind: "bill", id } };
  if (kind === "enquiry") return { view: "more/leads", panel: id === "latest" ? { kind: "lead", id: -1 } : n ? { kind: "lead", id: n } : null };
  if (kind && n) return { view: kind === "visit" ? "floor" : "people", panel: kind === "visit" ? { kind: "visit", id: n } : { kind: "person", id: n } };
  return { view: at, panel: null };
}
/** On a phone the name, the help button and the clinic share one line. */
const SHORT: Partial<Record<Me["role"], string>> = { staff: "Staff", tenant: "Tenant" };
const PLACES: Record<string, string> = { leads: "Enquiries", calls: "Calls", packages: "Packages", members: "Members", referrals: "Referrals", reports: "Reports", spending: "Money out", team: "Team", settings: "Settings", record: "Record", backup: "Backup" };
/** The name of the page, for the browser's tab and for people who listen. After a change of page the focus starts here, so the next step is its first button. */
function Title({ say }: { say: string }) {
  const { me } = useApp(), ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { document.title = `${say}, ${me.settings.clinic}`; return () => { document.title = me.settings.clinic; }; }, [say, me.settings.clinic]);
  return <h1 className="sr" ref={ref} tabIndex={-1}>{say}</h1>;
}
/** Takes a message away when its time is over, but not while someone points at it or stands in it with the keyboard. */
const fade = (id: number, ms: number, drop: () => void): void => { setTimeout(() => { const el = document.getElementById(`say-${id}`); if (el && (el.matches(":hover") || el.contains(document.activeElement))) fade(id, 1500, drop); else drop(); }, ms); };
const hash = () => { try { return location.hash.slice(1) || "floor"; } catch { return "floor"; } };
function Shell({ leave }: { leave: (why: string) => void }) {
  const [me, setMe] = useState<Me | null>(null), [version, setVersion] = useState(0), [start] = useState(() => named(hash())), [view, setView] = useState(start.view), [panel, setPanel] = useState<Panel | null>(start.panel), [note, setNote] = useState<Note | null>(null), [wrong, setWrong] = useState<Note | null>(null), [bell, setBell] = useState<{ id: number; say: string; to: Panel } | null>(null), narrow = useNarrow(), [off, setOff] = useState(false), count = useRef(0);
  const refresh = useCallback(() => setVersion((n) => n + 1), []), out = useRef(leave);
  out.current = leave;
  useEffect(() => { line.send("/api/get", { name: "me" }, { quiet: version > 0 }).then((v) => { setMe(v as Me); setOff(false); }, (e: Refused) => (e.code === 401 ? out.current(e.message === "Sign in first." ? "" : e.message) : setOff(true))); }, [version]);
  useEffect(() => line.listen(() => { setOff(false); refresh(); }, () => setOff(true)), [refresh]);
  useEffect(() => {
    // The clinic's day goes on while a screen stays open: look again each minute and when someone comes back to it.
    // Someone who types a long note is using the app too, so tell the server.
    let used = false;
    const touch = () => { used = true; };
    const t = setInterval(() => { if (used) { used = false; line.send("/api/get", { name: "home" }).catch(() => {}); } if (document.visibilityState === "visible") refresh(); }, 60_000), back = () => document.visibilityState === "visible" && refresh(), move = () => { const to = named(hash()); setView(to.view); setPanel(to.panel); };
    document.addEventListener("visibilitychange", back); window.addEventListener("hashchange", move);
    for (const e of ["pointerdown", "keydown"]) document.addEventListener(e, touch, { passive: true, capture: true });
    return () => { for (const e of ["pointerdown", "keydown"]) document.removeEventListener(e, touch, { capture: true }); clearInterval(t); document.removeEventListener("visibilitychange", back); window.removeEventListener("hashchange", move); };
  }, [refresh]);
  const tell = useCallback((say: string, bad = false, undo?: number) => { const id = ++count.current, set = bad ? setWrong : setNote; set({ id, say, bad, ...(undo === undefined ? {} : { undo }) }); if (!bad) setWrong(null); fade(id, undo ? 20_000 : bad ? 7000 : 4500, () => set((n) => (n?.id === id ? null : n))); }, []);
  const ring = useCallback((say: string, to: Panel) => { const id = ++count.current; setBell({ id, say, to }); fade(id, 15_000, () => setBell((n) => (n?.id === id ? null : n))); }, []);
  // Whoever has the list open has seen the news.
  useEffect(() => { if (panel?.kind === "asks") setBell(null); }, [panel, bell]);
  useEffect(() => { const hear = (e: Event) => tell(String((e as CustomEvent).detail)); window.addEventListener("say", hear); return () => window.removeEventListener("say", hear); }, [tell]);
  const go = useCallback((v: string) => { setView(v); setPanel(null); window.scrollTo({ top: 0 }); try { history.pushState(null, "", `#${v}`); } catch { /* a page inside another page may not change its address */ } }, []);
  const app = useMemo<Shared | null>(() => {
    if (!me) return null;
    const post = async (path: string, input: object = {}, o?: { headers?: Record<string, string>; raw?: Blob }) => {
      try { const v = (await line.send(path, path === "/api/do" ? input : { input }, o)) as Record<string, unknown>; if (typeof v["say"] === "string" && v["say"]) tell(v["say"], false, typeof v["undo"] === "number" ? v["undo"] : undefined); refresh(); return v; }
      catch (e) { const r = e as Refused; if (r.code === 401) out.current(r.message); else tell(r.message, true); return null; }
    };
    return { me, version, refresh, go, post, tell, ring, open: setPanel, close: () => setPanel(null), can: (r) => me.rights.includes(r), leave: () => out.current(""), do: (name, input = {}) => post("/api/do", { name, input }) as never };
  }, [me, version, refresh, go, tell, ring]);
  useEffect(() => { if (me) document.documentElement.dataset["motion"] = me.motion; }, [me?.motion]);
  if (!app || !me) return <div className="sign"><p className="hush" role="status">{off ? "The clinic server does not answer. Trying again…" : "One moment…"}</p></div>;
  const [main = "floor", sub] = view.split("/"), tabs = TABS.filter((t) => t[3](app.can)), here = tabs.some((t) => t[0] === main) ? main : "floor";
  return (
    <AppContext value={app}><MotionConfig reducedMotion={me.motion === "still" ? "always" : "user"} transition={springy}>
      <div className="shell"><a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>("main h1")?.focus(); }}>Skip to the content</a>
        <nav className="rail" data-part="Rail" aria-label="Main">{tabs.map(([v, label, icon]) => <button key={v} aria-current={v === here ? "page" : undefined} onClick={() => go(v)}>{v === here && <motion.i layoutId="blob" className="blob" />}<Icon n={icon} size={24} /><span>{label}</span></button>)}</nav>
        <div className="body">
          <header><strong className="brand" title={me.settings.clinic}>{me.settings.clinic}</strong>{app.can("patients") ? <Find /> : <span className="find" />}<Help /><button className="who-am" onClick={() => setPanel({ kind: "you" })}><Face name={me.name} tone={me.doctors.find((d) => d.id === me.id)?.tone} /><span><b>{narrow ? called(me.name) : me.name.replace(/^(Dr\. \S+).*/, "$1").split(" ").slice(0, 2).join(" ")}</b><span>{(narrow && SHORT[me.role]) || me.job}</span></span></button></header>
          <Strip off={off} />
          <main key={here}><Title say={(here === "more" && PLACES[sub ?? ""]) || (tabs.find((t) => t[0] === here)?.[1] ?? "Today")} />{here === "floor" ? <Floor /> : here === "time" ? <River day={sub} /> : here === "people" ? <People /> : here === "money" ? <Till /> : here === "stock" ? <Shelf /> : <More at={sub} />}</main>
        </div>
      </div>
      <AnimatePresence>{panel && <Drawer key={JSON.stringify(panel)} close={() => setPanel(null)}><Inside p={panel} /></Drawer>}</AnimatePresence>
      <div className="toasts"><div role="status" aria-live="polite"><AnimatePresence mode="popLayout">
        {note && <Toast key={note.id} id={note.id} icon="check" say={note.say}>{note.undo !== undefined ? <><button onClick={() => { setNote(null); void app.do("undo", { id: note.undo }); }}>Undo</button><button className="shut" aria-label="Close the message" onClick={() => setNote(null)}><Icon n="close" size={20} /></button></> : <button onClick={() => setNote(null)}>OK</button>}</Toast>}
        {bell && panel?.kind !== "asks" && <Toast key={bell.id} id={bell.id} icon="help" say={bell.say}><button onClick={() => { setPanel(bell.to); setBell(null); }}>Open</button></Toast>}
      </AnimatePresence></div><div role="alert"><AnimatePresence mode="popLayout">
        {wrong && <Toast key={wrong.id} id={wrong.id} icon="alert" say={wrong.say} bad><button onClick={() => setWrong(null)}>OK</button></Toast>}
      </AnimatePresence></div></div>
    </MotionConfig></AppContext>
  );
}
/** One message on top. Bad news shakes once, and is read out at once. After a press on the keyboard the focus goes back into the panel or the page. */
function Toast({ id, icon, say, bad = false, children, ref }: { id: number; icon: IconName; say: string; bad?: boolean; children: ReactNode; ref?: Ref<HTMLDivElement> }) {
  return <motion.div ref={ref} id={`say-${id}`} className={bad ? "toast bad" : "toast"} onClick={(e) => { if (!e.detail) document.querySelector<HTMLElement>(".drawer, main h1")?.focus({ preventScroll: true }); }} initial={{ opacity: 0, y: -40, scale: 0.8 }} animate={bad ? { opacity: 1, y: 0, scale: 1, x: [0, -10, 9, -6, 3, 0] } : { opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -20 }} transition={{ ...springy, x: { duration: 0.45 } }}><Icon n={icon} /><span>{say}</span>{children}</motion.div>;
}
/** The line under the header: demo data, the clinic's time, and trouble with the connection. */
function Strip({ off }: { off: boolean }) {
  const { me } = useApp(), now = useNow();
  return <p className="demo">{off ? <b role="alert">No connection. What you see may be old.</b> : <>{me.settings.demo && <b>DEMO DATA</b>} {clock(now.min)}, {dmy(now.date)}{me.settings.demo && <span className="wideonly">. Demo time, starts at 11:40 AM</span>}{me.mustChange && <b> Choose your own password: tap your name.</b>}</>}</p>;
}
function Find() {
  const { open } = useApp(), [q, setQ] = useState(""), { data } = useGet(q.trim() ? "patients" : null, { q: q.trim(), limit: 6, all: true });
  return <div className="find" data-part="Search"><Icon n="search" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { const p = data?.list[0]; if (e.key === "Enter" && p) { open({ kind: "person", id: p.id }); setQ(""); } if (e.key === "Escape") setQ(""); }} placeholder="Find a patient" aria-label="Find a patient by name, mobile or ID" autoComplete="off" />
    <AnimatePresence>{q.trim() && data && <motion.ul className="found" initial={{ opacity: 0, scale: 0.96, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}>
      {data.list.map((p) => <li key={p.id}><button onClick={() => { open({ kind: "person", id: p.id }); setQ(""); }}><Face name={p.name} flag={p.flag} /><b>{p.name}</b><span>{p.mobile}</span></button></li>)}
      {data.list.length === 0 && <li className="none">No patient matches “{q}”. <button className="link" onClick={() => { open({ kind: "new", name: q }); setQ(""); }}>Add a new patient</button></li>}
    </motion.ul>}</AnimatePresence></div>;
}
function Inside({ p }: { p: Panel }) {
  const { open } = useApp(), person = (id: number) => open({ kind: "person", id });
  switch (p.kind) {
    case "visit": return <Visit id={p.id} />;
    case "finish": return <Session id={p.id} finish />;
    case "session": return <Session id={p.id} finish={false} />;
    case "consent": return <Consent from={p} />;
    case "person": return <Person id={p.id} />;
    case "edit": return <PatientForm id={p.id} done={person} />;
    case "new": return <PatientForm name={p.name} done={(id) => (p.then === "book" ? open({ kind: "book", who: id, ...(p.walkin ? { walkin: true } : {}), ...(p.service ? { service: p.service } : {}) }) : person(id))} />;
    case "convert": return <Convert id={p.id} />;
    case "rx": return <Rx patient={p.patient} fix={p.fix} />;
    case "rxview": return <RxView id={p.id} />;
    case "photo": return <AddPhoto patient={p.patient} />;
    case "compare": return <Compare patient={p.patient} />;
    case "book": return <Book from={p} />;
    case "block": return <Block from={p} />;
    case "bill": return <BillPanel id={p.id} back={p.back} />;
    case "sell": return <Sell who={p.who} item={p.item} />;
    case "packsell": return <PackSell who={p.who} />;
    case "pack": return <PackPanel id={p.id} patient={p.patient} />;
    case "advance": return <Advance patient={p.patient} />;
    case "item": return <ItemPanel id={p.id} />;
    case "stockin": return <StockIn item={p.item} />;
    case "itemedit": return <ItemEdit id={p.id} />;
    case "lead": return <LeadPanel id={p.id} />;
    case "message": return <Message name={p.name} mobile={p.mobile} lead={p.lead !== undefined} />;
    case "send": return <SendMany />;
    case "call": return <CallPanel patient={p.patient} />;
    case "refer": return <Refer />;
    case "join": return <Join who={p.who} />;
    case "expense": return <Expense />;
    case "user": return <UserPanel id={p.id} />;
    case "service": return <ServicePanel id={p.id} />;
    case "plan": return <PlanPanel id={p.id} />;
    case "memberplan": return <MemberPlanPanel id={p.id} />;
    case "text": return <TextPanel id={p.id} />;
    case "template": return <TemplatePanel id={p.id} />;
    case "link": return <Links from={p} />;
    case "todo": return <ToDo />;
    case "desk": return <Desk appt={p.appt} />;
    case "confirm": return <Confirm lead={p.lead} />;
    case "late": return <Late appt={p.appt} />;
    case "unfinished": return <Unfinished />;
    case "outcome": return <Outcome call={p.call} />;
    case "tomove": return <ToMove doctor={p.doctor} />;
    case "next": return <Next appt={p.appt} />;
    case "asked": return <Asked patient={p.patient} />;
    case "refuse": return <Refuse appt={p.appt} />;
    case "sendover": return <SendOver patient={p.patient} />;
    case "ask": return <Ask from={p} />;
    case "asks": return <Asks key={p.at ?? 0} first={p.at} />;
    case "closeday": return <CloseDay date={p.date} />;
    case "you": return <You />;
    case "notice": return <Notice />;
  }
}
theme.apply(theme.get());
if (!await framed()) createRoot(document.getElementById("root") as HTMLElement).render(<Root />);
