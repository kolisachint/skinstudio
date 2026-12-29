import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { STATUS } from "../core/words";
import { clock, dmy } from "../core/kit";
import { useApp, useGet, useNow, useSend } from "./client";
import { Allergy, Because, Days, Empty, Face, More, useFresh, Wait } from "./bits";
import { Path, step } from "./floor";
import { Ring } from "./people";

// One visit, and what the doctor and the treatment staff do around it.

export function Visit({ id }: { id: number }) {
  const app = useApp(), { open, can } = app, now = useNow(), q = useGet("visit", { id }), a = q.data, [moving, setMoving] = useState(false), [date, setDate] = useState<string | null>(null), on = date ?? (a && a.date > now.date ? a.date : now.date), strip = useFresh(), [busy, run] = useSend();
  const slots = useGet(moving && a ? "slots" : null, { date: on, service: a?.service, patient: a?.patient, ignore: id }), free = useMemo(() => slots.data ?? [], [slots.data]);
  if (!a) return <Wait q={q}>{null}</Wait>;
  const early = ["booked", "confirmed"].includes(a.status), live = can("book") && (early || a.status === "arrived") && a.date >= now.date, r = a.record as Record<string, string | number | null> | null;
  return (
    <>
      <motion.div className={`tone-${a.tone}`} initial={{ scale: 0.4, rotate: -14 }} animate={{ scale: 1, rotate: 0 }}><Face name={a.name} big tone={a.tone} /></motion.div>
      <h2>{a.name}</h2><p>{a.what} with {a.short}<br />{dmy(a.date)}, {clock(a.start)} to {clock(a.start + a.mins)}, {a.roomName.toLowerCase()}{a.mobile && <><br />{a.mobile}</>}</p>
      <Path status={a.status} />{(a.status === "noshow" || a.status === "cancelled") && <p className="warn">{STATUS[a.status]}</p>}
      <Allergy of={a.allergies} />{a.pack && <Ring k={a.pack} />}
      {moving ? <div className="stack" key={strip}><Days value={on} set={setDate} ahead={8} />
        {free.map((d) => <div key={d.id}><h3>{d.short}</h3><div className="chips">{d.times.filter((t) => t % 30 === 0).map((t) => <button key={t} disabled={busy} onClick={() => run(async () => { if (await app.do("visit.move", { id, date: on, start: t, doctor: d.id })) app.close(); })}>{clock(t)}</button>)}</div>{d.times.length === 0 && <Empty>Nothing is free that day.</Empty>}</div>)}
        <button className="btn ghost" onClick={() => setMoving(false)}>Keep the time</button></div>
        : <div className="stack">
          {a.next ? <button className="btn" disabled={busy || Boolean(a.hold)} onClick={() => { if (a.next?.ask) step(app, a); else void run(async () => { if (await app.do(a.status === "arrived" ? "visit.start" : "visit.arrive", { id })) app.close(); }); }}>{a.next.word}</button> : a.today && ["arrived", "inroom"].includes(a.status) && <Empty>{a.short} {a.status === "arrived" ? "starts" : "finishes"} this visit.</Empty>}
          {a.hold && <Empty>{a.hold}.</Empty>}
          {a.status === "booked" && can("book") && !a.late && <button className="btn ghost" onClick={() => void app.do("visit.confirm", { id })}>They confirmed</button>}
          {a.invoice && can("money") && <button className="btn ghost" onClick={() => open({ kind: "bill", id: a.invoice ?? "" })}>{a.due > 0 ? "Take the payment" : "Open the bill"}</button>}
          {can("patients") && <div className="two">{live && <button className="btn ghost" onClick={() => setMoving(true)}>Move</button>}<button className="btn ghost" onClick={() => open({ kind: "person", id: a.patient })}>Open patient</button></div>}
          {live && <More say={early && a.late ? "Did not come, or cancel" : "Cancel this visit"}>{early && a.late && <button className="btn ghost" onClick={() => run(async () => { if (await app.do("visit.close", { id, as: "noshow" })) app.close(); })}>Did not come</button>}
            <Because ask="Cancel the visit" go="Cancel it" send={async (why) => { if (await app.do("visit.close", { id, as: "cancelled", why })) app.close(); }} /></More>}
        </div>}
      {r && <div className="facts" data-part="Session"><h3>Session record</h3><dl>{([["Area", r["area"]], ["Done by", r["operatorName"]], ["Energy", r["energy"]], ["Pulse", r["pulse"]], ["Passes", r["passes"]], ["Shots", r["shots"]], ["Skin", r["skin"]], ["What happened", r["adverse"]], ["Note", r["note"]], ["Next session", r["next"] ? dmy(String(r["next"])) : ""]] as const).filter((x) => x[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>}
      {a.note && <p>{a.note}{a.by ? <span className="hush"> {a.by}</span> : null}</p>}
      {a.used.length > 0 && <Empty>Used: {a.used.map((u) => `${u.qty} × ${u.name}`).join(", ")}</Empty>}
      {a.status === "done" && a.pack && can("owner") && <Because ask="Give the session back" go="Give it back" send={(why) => app.do("session.reverse", { id, why })} />}
    </>
  );
}

/** What the doctor wants next: which treatment, how many sessions, and when. Reception books it. */
export function Next({ appt }: { appt: number }) { return <Empty>{appt}</Empty>; }
/** The questions of a first visit. */
export function Asked({ patient }: { patient: number }) { return <Empty>{patient}</Empty>; }
/** The patient does not agree to the treatment. */
export function Refuse({ appt }: { appt: number }) { return <Empty>{appt}</Empty>; }
/** The tenant doctor sends a patient to the clinic. */
export function SendOver({ patient }: { patient: number }) { return <Empty>{patient}</Empty>; }
