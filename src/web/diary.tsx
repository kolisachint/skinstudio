import { LayoutGroup, motion, type PanInfo, useAnimationControls } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Card } from "../core/diary";
import { STATUS } from "../core/words";
import { addDays, clock, dmy, initials, plural, weekday } from "../core/kit";
import { type Panel, useApp, useGet, useNow, useSend } from "./client";
import { Allergy, Choose, Chips, Days, Empty, Field, fine, first, Form, Tick, useNarrow, Wait, whole, Who } from "./bits";
import { Key, Running, under } from "./floor";
import { Icon } from "./icons";
import { inPart, offered as offer } from "./steps";

// The diary: a river of time for one day, or a whole week of one doctor, room or machine.

type By = "doctor" | "room" | "machine";
/** The visit that was just booked or moved, for the page that the patient can get about it. */
interface Send { patient: number; appt: number }
interface Away { id: number; start: number; mins: number; why: string }
export function River({ day: start }: { day?: string | undefined }) {
  const app = useApp(), { me, open, can } = app, now = useNow(), { open: O, close: C } = me.settings, SPAN = C - O;
  const [by, setBy] = useState<By>("doctor"), [week, setWeek] = useState(false), [pick, setPick] = useState<number | null>(null), [date, setDate] = useState(start ?? now.date), [moved, setMoved] = useState<Send | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (start) setDate(start); }, [start]);
  const all = by === "doctor" ? me.doctors.map((x) => ({ id: x.id, name: x.short })) : by === "room" ? me.rooms : me.machines, one = all.find((x) => x.id === pick) ?? all.find((x) => x.id === me.id) ?? all[0];
  const monday = addDays(date, -((["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].indexOf(weekday(date)) + 7) % 7));
  const d = useGet(week ? null : "day", { date }), w = useGet(week && one ? "week" : null, { by, id: one?.id, from: monday });
  const visits = (week ? w.data?.visits : d.data?.visits)?.filter((a) => a.status !== "cancelled") ?? [];
  const lanes: { key: string; name: string; date: string; doctor?: number; away: Away[]; list: Card[] }[] = week
    ? (w.data?.days ?? []).map((x) => ({ key: x.date, name: `${weekday(x.date).slice(0, 3)} ${dmy(x.date).slice(0, 5)}`, date: x.date, ...(by === "doctor" && one ? { doctor: one.id } : {}), away: x.away, list: visits.filter((a) => a.date === x.date) }))
    : all.map((l) => ({ key: String(l.id), name: l.name, date, ...(by === "doctor" ? { doctor: l.id } : {}), away: by === "doctor" ? d.data?.away[l.id] ?? [] : [], list: visits.filter((a) => a[by] === l.id) }));
  const ready = d.data !== undefined && !week && date === now.date, narrow = useNarrow();
  useEffect(() => { const el = box.current; if (el && ready) el.scrollLeft = ((now.min - O) / SPAN) * el.scrollWidth - el.clientWidth / 2; }, [ready]);
  const drop = async (a: Card, i: PanInfo): Promise<boolean> => {
    const el = box.current?.querySelector<HTMLElement>(".track");
    if (!el) return false;
    const mins = Math.round(((i.offset.x / el.clientWidth) * SPAN) / 15) * 15, lane = lanes.find((l) => l.key === under(i, "data-lane")?.dataset["lane"]), doctor = lane?.doctor ?? a.doctor, on = lane?.date ?? a.date;
    if (mins === 0 && doctor === a.doctor && on === a.date) return true;
    const r = await app.do("visit.move", { id: a.id, date: on, start: a.start + mins, doctor });
    if (r) setMoved(r.send);
    return r !== null;
  };
  const hours = Array.from({ length: Math.floor(SPAN / 60) + 1 }, (_, i) => O + i * 60), q = week ? w : d, pct = (m: number) => `${(m / SPAN) * 100}%`;
  return (
    <>
      <div className="bar-top">
        <Days value={date} set={setDate} back={2} ahead={7} />
        <div className="seg span" role="group" aria-label="Day or week">{([false, true] as const).map((x) => <button key={String(x)} aria-pressed={week === x} onClick={() => setWeek(x)}>{week === x && <motion.i layoutId="span" className="blob" />}<span>{x ? "Week" : "Day"}</span></button>)}</div>
        {me.machines.length > 0 && <div className="seg by" role="group" aria-label="Lanes">{(["doctor", "room", "machine"] as const).map((x) => <button key={x} aria-pressed={by === x} onClick={() => { setBy(x); setPick(null); }}>{by === x && <motion.i layoutId="by" className="blob" />}<span>{x[0]?.toUpperCase()}{x.slice(1)}</span></button>)}</div>}
        {can("book") && <button className="btn" onClick={() => open({ kind: "book", date: date < now.date ? now.date : date })}><Icon n="plus" />Book</button>}
      </div>
      {week && all.length > 1 && one && <div className="under"><Chips from={all.map((x) => [x.id, x.name] as const)} value={one.id} set={setPick} label={`Whose week, by ${by}`} /></div>}
      <Wait q={q}><div className={`river ${week ? "week" : ""}`} ref={box} data-part="River">
        <div className="track" style={{ minWidth: narrow ? SPAN * 3 : Math.max(1130, SPAN * 2.1) }}>
          <div className="hours">{hours.map((h) => <span key={h} style={{ left: pct(h - O) }}>{clock(h).replace(":00", "")}</span>)}</div>
          {(week ? lanes.some((l) => l.date === now.date) : date === now.date) && now.min >= O && now.min <= C && !week && <div className="nowline" style={{ left: pct(now.min - O) }}><b>Now</b></div>}
          <LayoutGroup>
            {lanes.map((l) => (
              <div className={`stream ${week && l.date === now.date ? "now" : ""}`} key={l.key} data-lane={l.key} onClick={(e) => {
                if (e.target !== e.currentTarget || !can("book") || l.date < now.date) return;
                const r = e.currentTarget.getBoundingClientRect();
                open({ kind: "book", date: l.date, start: O + Math.floor((((e.clientX - r.left) / r.width) * SPAN) / 15) * 15, ...(l.doctor ? { doctor: l.doctor } : {}) });
              }}>
                <h2>{l.name}</h2>
                {l.away.map((b) => { const mine = b.id > 0 && can("book") && (me.role === "owner" || me.role === "reception" || l.doctor === me.id), s = { left: pct(b.start - O), width: pct(b.mins) }; return mine ? <button key={b.start} className="away can" style={s} onClick={() => open({ kind: "block", ...(l.doctor ? { doctor: l.doctor } : {}), date: l.date })}>{b.why}</button> : <span key={b.start} className="away" style={s}>{b.why}</span>; })}
                {l.list.map((a) => <Leaf key={a.id} a={a} left={pct(a.start - O)} width={`calc(${pct(a.mins)} - 3px)`} live={can("book") && ["booked", "confirmed", "arrived"].includes(a.status) && a.date >= now.date} open={() => open({ kind: "visit", id: a.id })} drop={(i) => drop(a, i)} />)}
              </div>
            ))}
          </LayoutGroup>
        </div>
      </div></Wait>
      <p className="tip">{!can("book") ? "Tap a visit to see it." : fine ? "Drag a visit to move it. Tap an empty place to book." : "Tap a visit to move it. Tap an empty place to book."} {can("book") && <button className="link" onClick={() => open({ kind: "block", date: date < now.date ? now.date : date })}>Block time or leave</button>}{moved && <SendDetails send={moved} as="link">Send the new time</SendDetails>}<Running /><Key /></p>
    </>
  );
}
function Leaf({ a, left, width, live, open, drop }: { a: Card; left: string; width: string; live: boolean; open: () => void; drop: (i: PanInfo) => Promise<boolean> }) {
  const ctl = useAnimationControls(), moved = useRef(false), say = `${a.name}, ${a.what}, ${clock(a.start)}, ${STATUS[a.status]}${a.wants ? `. Wants another time: ${a.wants}` : ""}`;
  return (
    <motion.button layout layoutId={`b-${a.id}`} className={`leaf ${a.status} tone-${a.tone}`} style={{ left, width }} drag={fine && live} dragSnapToOrigin dragMomentum={false} whileDrag={{ scale: 1.05, zIndex: 40 }} onDragStart={() => { moved.current = true; }}
      onDragEnd={(_, i) => { void drop(i).then((ok) => { if (!ok) void ctl.start({ rotate: [0, -4, 4, -3, 2, 0], transition: { duration: 0.45 } }); }); setTimeout(() => { moved.current = false; }, 60); }}
      animate={ctl} onClick={() => { if (!moved.current) open(); }} title={say} aria-label={say}>
      {a.wants && <i className="wish"><Icon n="clock" size={16} /></i>}
      {a.mins < 30 ? <b className="ini">{initials(a.name)}</b> : <><b>{first(a.name)}</b><span>{a.what}</span></>}
    </motion.button>
  );
}

/** Offers the private page with the time and the place. Nothing goes out by itself. */
export function SendDetails({ send, children, as = "btn", back }: { send: Send; children: string; as?: "btn" | "btn ghost" | "link"; back?: Panel | undefined }) {
  const { open } = useApp(), p = useGet("patient", { id: send.patient }).data;
  return <button type="button" className={as} disabled={!p} onClick={() => p && open({ kind: "link", patient: send.patient, name: p.name, mobile: p.mobile ?? "", visit: send.appt, ...(back ? { back } : {}) })}>{children}</button>;
}
/** What was just booked, and the offer to send it. */
export function Booked({ say, send, here = false, back }: { say: string; send: Send; here?: boolean; back?: Panel | undefined }) {
  const app = useApp();
  return <><h2>{say.split(/(\d\d-\d\d-\d{4})/).map((t, i) => i % 2 ? <span key={i} className="nb">{t}</span> : t)}</h2><p>{here ? "They are on the list of people who wait." : "You can send a private page with the time and the place. Nothing goes out before you press send."}</p>
    <div className="stack">{!here && <SendDetails send={send} back={back}>Send the visit details</SendDetails>}<button className={here ? "btn" : "btn ghost"} onClick={() => (back ? app.open(back) : app.close())}>{back ? "Back to the desk" : "Done"}</button>{here && <SendDetails send={send} as="btn ghost" back={back}>Send the visit details</SendDetails>}</div></>;
}
/** Another time for a visit. A wished day and part of the day come first. One tap on a time moves the visit. */
export function Move({ id, day = null, part = "", back, done }: { id: number; day?: string | null; part?: string; back?: () => void; done?: (r: { say: string; send: Send }) => void }) {
  const app = useApp(), now = useNow(), q = useGet("visit", { id }), a = q.data, [date, setDate] = useState<string | null>(null), [all, setAll] = useState(false), [made, setMade] = useState<{ say: string; send: Send } | null>(null), [busy, run] = useSend();
  const on = date ?? (day && day >= now.date ? day : a && a.date > now.date ? a.date : now.date), slots = useGet(a && !made ? "slots" : null, { date: on, service: a?.service, patient: a?.patient, ignore: id });
  if (made) return <Booked {...made} />;
  if (!a) return <Wait q={q}>{null}</Wait>;
  const free = [...(slots.data ?? [])].sort((x, y) => Number(y.id === a.doctor) - Number(x.id === a.doctor)), fits = free.some((d) => inPart(d.times, part).length), few = part !== "" && fits && !all;
  return <div className="stack"><Days value={on} set={setDate} ahead={8} />
    {part && slots.data && <p className="hush">{fits ? `Asked for the ${part}.` : `Nothing is free in the ${part} that day.`} {few && <button type="button" className="link" onClick={() => setAll(true)}>Show the whole day</button>}</p>}
    <Wait q={slots}>{free.map((d) => { const t = offer(few ? inPart(d.times, part) : d.times); return t.length > 0 && <div key={d.id}><h3>{d.short}</h3><div className="chips" role="group" aria-label={`Free times of ${d.short}`}>{t.map((x) => <button type="button" key={x} disabled={busy} onClick={() => run(async () => { const r = await app.do("visit.move", { id, date: on, start: x, doctor: d.id }); if (r) (done ?? setMade)(r); })}>{clock(x)}</button>)}</div></div>; })}
      {!free.some((d) => d.times.length) && <Empty>Nothing is free that day. Try another day.</Empty>}</Wait>
    {back && <button type="button" className="btn ghost" onClick={back}>Keep the time</button>}</div>;
}

/** Books a visit, or takes in someone who just walked in. Only free times are offered. `booked` runs once it is saved. */
export function Book({ from, booked }: { from: Extract<Panel, { kind: "book" }>; booked?: () => Promise<unknown> }) {
  const app = useApp(), { me, open } = app, now = useNow();
  const [who, setWho] = useState<number | null>(from.who ?? null), [service, setService] = useState<number | null>(from.service ?? null), [doctor, setDoctor] = useState<number | null>(from.doctor ?? null), [date, setDate] = useState(from.date && from.date >= now.date ? from.date : now.date), [at, setAt] = useState<number | null>(from.start ?? null), [walk, setWalk] = useState(from.walkin ?? false), [made, setMade] = useState<{ say: string; send: Send } | null>(null), [busy, run] = useSend();
  // The doctor's plan belongs to this patient and this treatment. Something else is a booking of its own.
  const plan = from.plan && who === from.who && service === from.service ? from.plan : null;
  const p = useGet(who === null ? null : "patient", { id: who }).data, own = p ? me.doctors.filter((d) => (p.tenant ? d.tenant : !d.tenant)) : me.doctors, offered = me.services.filter((s) => s.active && own.some((d) => d.does.includes(s.id)));
  const ok = who !== null && service !== null && offered.some((s) => s.id === service), slots = useGet(ok && !walk ? "slots" : null, { date, service, patient: who }), free = slots.data ?? [], chosen = free.find((d) => d.id === doctor) ?? free.find((d) => d.times.length) ?? free[0];
  const why = useGet(ok && !walk && at !== null && chosen ? "clash" : null, { patient: who, service, doctor: chosen?.id, date, start: at }).data?.why ?? null, times = chosen?.times ?? [], near = why && at !== null ? [...times].sort((a, b) => Math.abs(a - at) - Math.abs(b - at)).slice(0, 4).sort((a, b) => a - b) : [];
  const pack = p?.packs.find((k) => k.service === service && !k.closed && k.used < k.total && k.expiry >= date);
  if (made) return <Booked {...made} here={walk} back={from.back} />;
  return (
    <>
      <h2>{walk ? "Walk-in" : "Book a visit"}</h2>
      <Chips from={[["later", "Book a time"], ["now", "Here now"]] as const} value={walk ? "now" : "later"} set={(v) => { setWalk(v === "now"); if (v === "now") setDate(now.date); }} label="When" />
      <Who id={who} set={(id) => { setWho(id); }} fresh={(name) => open({ kind: "new", name, then: "book", walkin: walk, ...(service ? { service } : {}) })} />
      <Allergy of={p?.allergies ?? []} />
      <h3>Treatment</h3><Chips from={offered.map((s) => [s.id, s.name] as const)} value={service} set={setService} label="Treatment" />
      {plan && <p className="hush">The doctor planned this.</p>}
      {pack && <p className="hush">Uses a session of “{pack.name}”. {plural(pack.total - pack.used, "session")} left.</p>}
      {!walk && ok && free.length > 0 && <><h3>Doctor</h3><Chips from={free.map((d) => [d.id, d.short] as const)} value={chosen?.id ?? null} set={setDoctor} label="Doctor" /></>}
      {!walk && <><h3>Day</h3><Days value={date} set={setDate} ahead={8} /></>}
      {!walk && ok && slots.data && <><h3>Time</h3>
        {why && <motion.p className="warn" role="alert" key={why} initial={{ x: 0 }} animate={{ x: [0, -8, 8, -5, 0] }}>{why} {near.length ? "Close by:" : ""}</motion.p>}
        <div className="chips" role="group" aria-label="Time">{(why && near.length ? near : times.filter((t) => t % 30 === 0 || t === at)).map((t) => <button type="button" key={t} aria-pressed={at === t} onClick={() => setAt(t)}>{clock(t)}</button>)}</div>
        {times.length === 0 && !why && <Empty>Nothing is free that day{chosen ? ` with ${chosen.short}` : ""}. Try another day.</Empty>}</>}
      {walk ? <button className="btn" disabled={!ok || busy} onClick={() => run(async () => { const r = await app.do("visit.walkin", { patient: who, service, plan }); if (r) { setMade(r); await booked?.(); } })}>Check in now</button>
        : <button className="btn" disabled={!ok || at === null || Boolean(why) || !chosen || busy} onClick={() => run(async () => { const r = await app.do("visit.book", { patient: who, service, doctor: chosen?.id, date, start: at, plan }); if (r) { setMade(r); await booked?.(); } })}>{ok && at !== null && !why ? `Book ${clock(at)}` : "Book"}</button>}
    </>
  );
}
export function Block({ from }: { from: Extract<Panel, { kind: "block" }> }) {
  const app = useApp(), { me } = app, now = useNow(), s = me.settings, may = me.role === "owner" || me.role === "reception" ? me.doctors : me.doctors.filter((d) => d.id === me.id);
  const [doctor, setDoctor] = useState(String(from.doctor && may.some((d) => d.id === from.doctor) ? from.doctor : may[0]?.id ?? "")), [date, setDate] = useState(from.date ?? now.date), [to, setTo] = useState(""), [all, setAll] = useState(false), [start, setStart] = useState(s.open), [mins, setMins] = useState("60"), [why, setWhy] = useState("Leave"), [busy, run] = useSend();
  const due = useGet(doctor ? "blocked" : null, { doctor: Number(doctor) }).data?.length ?? 0;
  const there = useGet("day", { date }).data?.away[doctor as never] as Away[] | undefined, half = Array.from({ length: Math.floor((s.close - s.open) / 30) }, (_, k) => s.open + k * 30);
  return (
    <Form title="Block time" busy={busy} go="Block it" send={() => run(async () => { const r = await app.do("block.add", { doctor: Number(doctor), date, to: to || date, all, start, mins: whole(mins), why }); if (r?.move.length) app.open({ kind: "tomove", doctor: Number(doctor) }); else if (r) app.close(); })}>
      <Choose label="Doctor" value={doctor} set={setDoctor} from={may.map((d) => [String(d.id), d.short])} />
      <div className="pair"><Field label="From" type="date" value={date} set={setDate} /><Field label="Until (optional)" type="date" value={to} set={setTo} /></div>
      <Tick on={all} set={setAll}>The whole day</Tick>
      {!all && <div className="pair"><Choose label="Start" value={String(start)} set={(v) => setStart(Number(v))} from={half.map((h) => [String(h), clock(h)])} /><Field label="Minutes" inputMode="numeric" value={mins} set={setMins} /></div>}
      <Field label="Reason" value={why} set={setWhy} />
      {due > 0 && <button type="button" className="row" onClick={() => app.open({ kind: "tomove", doctor: Number(doctor) })}><span><b>{due === 1 ? "1 booked visit lies" : `${due} booked visits lie`} in blocked time</b><span>Give {due === 1 ? "it" : "them"} a new time</span></span><Icon n="next" size={20} /></button>}
      {there?.some((b) => b.id > 0) && <div className="stack"><h3>Already blocked on {dmy(date)}</h3>{there.filter((b) => b.id > 0).map((b) => <div className="row" key={b.id}><span><b>{b.why}</b><span>{clock(b.start)} to {clock(b.start + b.mins)}</span></span><button type="button" className="btn small ghost" onClick={() => void app.do("block.drop", { id: b.id })}>Open again</button></div>)}</div>}
    </Form>
  );
}
