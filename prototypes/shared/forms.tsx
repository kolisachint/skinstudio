import { useEffect, useState } from "react";
import * as c from "./clinic";
import { clock, dmy } from "./format";
import type { Id, User } from "./types";
import type { Desk } from "./useClinic";

// Short forms that all three prototypes share. Each design passes its own class names.

export interface Look { btn: string; quiet: string; pills: string; hint: string; error: string }

/** Who is signed in. Each person has a login, so the record shows who did what. */
export function SignedIn({ d, onChange }: { d: Desk; onChange: (u: User) => void }) {
  return (
    <label className="role"><span className="sr">Signed in as</span>
      <select id="role" value={d.me.id} onChange={(e) => { const u = c.user(e.target.value); d.login(u.id); onChange(u); }}>
        {c.USERS.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.job.toLowerCase()}</option>)}
      </select>
    </label>
  );
}

export function FinishForm({ d, id, look, done }: { d: Desk; id: Id; look: Look; done: () => void }) {
  const [o, setO] = useState<c.Outcome>({ skin: null, action: "", note: "" });
  const [asked, setAsked] = useState(false);
  const a = c.appt(d.s, id);
  if (!a) return <p className={look.hint}>That visit was not found.</p>;
  if (a.status !== "inroom" || !c.treats(d.me, a)) return <><h2>Finish visit</h2><p className={look.hint}>{a.status === "done" ? "This visit is already finished." : `Only ${c.doctorName(a.doctor)} can finish this, once it has started.`}</p></>;
  const treated = c.svc(a.service).uses.length > 0;
  const gap = c.unsaid(a, o);
  return (
    <form className="form" data-part="Finish visit" onSubmit={(e) => { e.preventDefault(); setAsked(true); if (!gap && d.act((s, me) => c.finish(s, id, me, o))) done(); }}>
      <h2>Finish {c.patient(d.s, a.patient).name}</h2>
      <p className={look.hint}>{c.svc(a.service).name} with {c.doctorName(a.doctor)}</p>
      {treated && <><h3 id="skin">How did the skin react?</h3>
        <div className={look.pills} role="group" aria-labelledby="skin">{(Object.keys(c.SKIN) as c.Skin[]).map((k) => <button type="button" key={k} aria-pressed={o.skin === k} onClick={() => setO({ ...o, skin: k })}>{c.SKIN[k]}</button>)}</div></>}
      {o.skin === "other" && treated && <label>What happened, and what did you do?<textarea id="fin-action" rows={2} value={o.action} onChange={(e) => setO({ ...o, action: e.target.value })} /></label>}
      <label>{treated ? "Note (optional)" : "Note for the record (optional)"}<textarea id="fin-note" rows={2} value={o.note} onChange={(e) => setO({ ...o, note: e.target.value })} /></label>
      {asked && gap && <p className={look.error} role="alert">{gap}</p>}
      <p className={look.hint}>{c.willDo(d.s, a)}{d.me.id !== a.doctor ? ` The record says ${d.me.name} wrote this for ${c.doctorName(a.doctor)}.` : ""}</p>
      <button className={look.btn}>Finish visit</button>
    </form>
  );
}

export function ConsentForm({ d, id, look, done }: { d: Desk; id: Id; look: Look; done: () => void }) {
  const [signed, setSigned] = useState(false);
  const a = c.appt(d.s, id);
  if (!a) return <p className={look.hint}>That visit was not found.</p>;
  const p = c.patient(d.s, a.patient), sv = c.svc(a.service);
  if (c.consented(d.s, a)) return <><h2>Consent</h2><p className={look.hint}>{sv.uses.length ? `${p.name}'s consent for ${sv.name} is on file.` : `${sv.name} needs no signed form.`}</p></>;
  return (
    <form className="form" data-part="Consent" onSubmit={(e) => { e.preventDefault(); if (d.act((s, me) => c.agree(s, id, signed, me))) done(); }}>
      <h2>Consent for {sv.name}</h2>
      <p className={look.hint}>{p.name}, {p.age} years{p.guardian ? `. Guardian: ${p.guardian}` : ""}</p>
      <p>Explain the treatment, the risks, the care after it and the other choices. Then ask for a signature.</p>
      <label className="tick"><input id="agree" type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} />{p.age < 18 ? "The guardian" : p.name} signed the form, and I explained it</label>
      <p className={look.hint}>This covers the treatment only. Photos and offers need their own consent.</p>
      <button className={look.btn} disabled={!signed || !c.treats(d.me, a)}>Save consent</button>
    </form>
  );
}

const EMPTY: c.NewPatient = { name: "", mobile: "", age: "", gender: "", guardian: "", agreed: false, notice: false, offers: false };
export function NewPatientForm({ d, name, look, done, back }: { d: Desk; name?: string; look: Look; done: (id: Id) => void; back: () => void }) {
  const [f, setF] = useState<c.NewPatient>({ ...EMPTY, name: name ?? "" });
  const [asked, setAsked] = useState(false);
  const digits = f.mobile.replace(/\D/g, "");
  const same = digits.length === 10 && d.s.patients.some((x) => x.mobile.replace(/\D/g, "") === digits);
  const minor = /^\d+$/.test(f.age) && Number(f.age) < 18;
  const gap = c.missing(f);
  return (
    <form className="form" data-part="New patient" onSubmit={(e) => { e.preventDefault(); setAsked(true); if (gap) return; const id = d.add(f); if (id) done(id); }}>
      <label>Full name<input id="new-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="off" /></label>
      <label>Mobile, 10 digits<input id="new-mobile" inputMode="numeric" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} autoComplete="off" /></label>
      {same && <p className={look.hint}>Someone already uses this number. That is fine for a family member.</p>}
      <label>Age in years<input id="new-age" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} autoComplete="off" /></label>
      <div className={look.pills} role="group" aria-label="Gender">{([["F", "Female"], ["M", "Male"], ["X", "Other"]] as const).map(([k, t]) => <button type="button" key={k} aria-pressed={f.gender === k} onClick={() => setF({ ...f, gender: k })}>{t}</button>)}</div>
      {minor && <><label>Guardian's name<input id="new-guardian" value={f.guardian} onChange={(e) => setF({ ...f, guardian: e.target.value })} autoComplete="off" /></label>
        <label className="tick"><input id="new-agreed" type="checkbox" checked={f.agreed} onChange={(e) => setF({ ...f, agreed: e.target.checked })} />The guardian agrees</label></>}
      <label className="tick"><input id="new-notice" type="checkbox" checked={f.notice} onChange={(e) => setF({ ...f, notice: e.target.checked })} />Privacy notice given</label>
      <label className="tick"><input id="new-offers" type="checkbox" checked={f.offers} onChange={(e) => setF({ ...f, offers: e.target.checked })} />Agrees to offers by message (optional)</label>
      {asked && gap && <p className={look.error} role="alert">{gap}</p>}
      <div className="acts"><button className={look.btn}>Add patient</button><button type="button" className={look.quiet} onClick={back}>Back</button></div>
    </form>
  );
}

/** Notes that this person opened the file. The owner sees who opened it and what they did. */
export function FileLog({ d, id }: { d: Desk; id: Id }) {
  useEffect(() => { d.saw(id); }, [id, d.me.id]);
  if (!c.can(d.role, "log")) return null;
  const list = d.s.log.filter((l) => l.patient === id).slice(0, 5);
  return <details className="filelog" data-part="File log"><summary>Who used this file</summary><ul>{list.map((l, i) => <li key={list.length - i}><b>{c.user(l.who).name}</b> {l.what}, {dmy(l.date)} {clock(l.time)}</li>)}</ul></details>;
}
