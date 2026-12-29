import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { RxLine } from "../core/people";
import { addDays, clock, daysFrom, digits, dmy, inr, plural } from "../core/kit";
import { type Panel, save, useApp, useGet, useNow, useOnce, useSend } from "./client";
import { Allergy, Area, Because, Chips, Choose, Empty, Face, Field, Form, More, Open, same, springy, Tick, Wait, whole } from "./bits";
import { Icon } from "./icons";
import { printPage } from "./print";

// Patients: the crowd, one person's story, prescriptions, consent and photos.

export function People() {
  const { open, can } = useApp(), [q, setQ] = useState(""), [all, setAll] = useState(false), [limit, setLimit] = useState(60), g = useGet("patients", { q, all, limit }), intro = useOnce("people");
  return (
    <>
      <div className="bar-top solo"><input className="sift" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={g.data ? `Find among ${plural(g.data.n, "patient")}` : "Find a patient"} aria-label="Find a patient" autoComplete="off" />
        {can("edit") && <button className="btn" onClick={() => open({ kind: "new" })}><Icon n="plus" />New patient</button>}</div>
      <Wait q={g}><div className="crowd" data-part="Patients">{g.data?.list.map((p, i) => (
        <motion.button key={p.id} className={`person ${p.here ? `here tone-${p.tone || "coral"}` : ""} ${p.active ? "" : "off"}`} initial={intro ? { opacity: 0, scale: 0.7, y: 24 } : false} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ ...springy, delay: intro ? Math.min(i * 0.02, 0.4) : 0 }} whileTap={{ scale: 0.96 }} onClick={() => open({ kind: "person", id: p.id })}>
          <Face name={p.name} flag={p.flag} /><b>{p.name}</b><span>{p.here ? (p.here === "inroom" ? "In room" : "Waiting") : p.concern || p.mobile}</span>{p.due > 0 && <em>{inr(p.due)} due</em>}{!p.active && <em>Closed</em>}</motion.button>))}</div>
        {g.data?.list.length === 0 && <Empty>No patient matches “{q}”.</Empty>}
        {g.data && g.data.list.length >= limit && <button className="btn ghost" onClick={() => setLimit(limit + 60)}>Show more</button>}
        {can("edit") && <button className="link" onClick={() => setAll(!all)}>{all ? "Hide the closed files" : "Show closed files too"}</button>}</Wait>
    </>
  );
}
/** One arc per session. A used session fades. */
export function Ring({ k, children }: { k: { name: string; total: number; used: number; expiry: string; closed?: string | null }; children?: ReactNode }) {
  const now = useNow().date, l = Math.max(0, k.total - k.used), gap = 0.05, one = 1 / k.total, days = daysFrom(now, k.expiry);
  return (
    <div className="ring" data-part="Package"><svg viewBox="0 0 120 120" width="120" height="120" role="img" aria-label={`${l} of ${k.total} sessions left`}>
      {Array.from({ length: k.total }, (_, i) => <motion.circle key={i} cx="60" cy="60" r="48" pathLength={1} strokeDasharray={`${one - gap * Math.min(1, 6 / k.total)} 1`} transform={`rotate(${-90 + i * one * 360} 60 60)`} initial={false} animate={{ opacity: i < l ? 1 : 0.18 }} />)}
      <text x="60" y="58" textAnchor="middle">{l}</text><text className="sm" x="60" y="78" textAnchor="middle">left</text></svg>
      <p><b>{k.name}</b><br />{k.closed ? "Closed" : days < 0 ? `Ended ${dmy(k.expiry)}` : `Use before ${dmy(k.expiry)}${days < 30 ? `, ${plural(days, "day")} away` : ""}`}{children}</p></div>
  );
}
export function Person({ id }: { id: number }) {
  const app = useApp(), { open, can } = app, q = useGet("patient", { id }), p = q.data, [more, setMore] = useState(false), intro = useOnce("story");
  useEffect(() => { void app.post("/api/do", { name: "patient.opened", input: { id } }); }, [id]);
  if (!p) return <Wait q={q}>{null}</Wait>;
  const bill = p.bills.find((b) => b.due > 0), story = more ? p.story : p.story.slice(0, 8), left = p.packs.filter((k) => !k.closed && k.used < k.total), offers = p.consents.find((s) => s.kind === "offers" && !s.withdrawn);
  const tap = (m: { kind: string; id: number | string }) => m.kind === "visit" ? { kind: "visit", id: Number(m.id) } as const : m.kind === "rx" ? { kind: "rxview", id: Number(m.id) } as const : (m.kind === "bill" || m.kind === "package") && can("money") ? { kind: "bill", id: String(m.id) } as const : null;
  return (
    <>
      <motion.div initial={{ scale: 0.4, rotate: -14 }} animate={{ scale: 1, rotate: 0 }}><Face name={p.name} big /></motion.div>
      <h2>{p.name}</h2>
      <p>{p.age !== null ? `${p.age} years, ` : ""}{p.no}{p.mobile ? `, ${p.mobile}` : ""}{p.concern && <><br />{p.concern}</>}{p.guardian && <><br />Guardian: {p.guardian}</>}{p.tenant && can("money") && <><br />Patient of {p.tenant}</>}{p.member && <><br />Member, {p.member.name}, paid until {dmy(p.member.to)}</>}</p>
      {!p.active && <p className="warn">This file is closed. The person is hidden from daily lists.</p>}
      <Allergy of={p.allergies} />
      <div className="stack">
        {p.writes && p.active && <Open to={{ kind: "rx", patient: id }} icon="pen" quiet={false}>Write a prescription</Open>}
        <div className="two">{can("book") && p.active && <Open to={{ kind: "book", who: id }}>Book a visit</Open>}{can("money") && bill && <Open to={{ kind: "bill", id: bill.id }}>Take {inr(bill.due)}</Open>}</div>
        <More say="More for this patient">{can("money") && !p.tenant && p.active && <div className="two"><Open to={{ kind: "sell", who: id }}>New bill</Open><Open to={{ kind: "packsell", who: id }}>Sell a package</Open></div>}
        {can("edit") && <div className="two"><Open to={{ kind: "edit", id }}>Edit details</Open>{can("leads") && p.mobile && <Open to={{ kind: "message", patient: id, name: p.name, mobile: p.mobile }}>Message</Open>}</div>}
        {can("edit") && p.active && <Open to={{ kind: "link", patient: id, name: p.name, mobile: p.mobile ?? "" }}>Send a private link</Open>}
        {can("follow") && <Open to={{ kind: "call", patient: id }} icon="calls">Remind to call</Open>}</More>
      </div>
      {p.due > 0 && <p className="due">{inr(p.due)} due in all</p>}
      {p.advance > 0 && <button className="row" onClick={() => open({ kind: "advance", patient: id })}><span><b>{inr(p.advance)} paid in advance</b><span>Use it on the next bill</span></span></button>}
      {left.map((k) => <button key={k.id} className="plain" disabled={!can("owner")} onClick={() => open({ kind: "pack", id: k.id, patient: id })}><Ring k={k} /></button>)}
      {p.chart && <Photos p={p} id={id} />}
      {(p.chart || can("patients")) && <details className="fold"><summary>Consents</summary><div className="stack">
        {p.consents.map((s) => <div className="row" key={s.id}><span><b>{s.title}</b><span>{s.withdrawn ? `Withdrawn ${dmy(s.withdrawn)}` : `Signed by ${s.signer}, ${dmy(s.at)}${s.version ? `, text version ${s.version}` : ""}`}</span></span>{!s.withdrawn && (s.kind === "offers" || p.writes) && <button className="btn small ghost" onClick={() => void app.do("consent.withdraw", { id: s.id })}>Withdraw</button>}</div>)}
        <div className="chips">{!offers && <button onClick={() => open({ kind: "consent", patient: id, what: "offers", back: { kind: "person", id } })}>Offers by message</button>}{p.writes && (["photo", "marketing"] as const).filter((k) => !p.consents.some((s) => s.kind === k && !s.withdrawn)).map((k) => <button key={k} onClick={() => open({ kind: "consent", patient: id, what: k, back: { kind: "person", id } })}>{k === "photo" ? "Photos for care" : "Photos in promotion"}</button>)}</div></div></details>}
      <ol className="story" data-part="Story">{intro && <motion.i className="vine" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.8, ease: "easeOut" }} />}{!intro && <i className="vine" />}
        {story.map((m, i) => { const to = tap(m), inner = <><time>{dmy(m.date)}{m.kind === "visit" ? `, ${clock(m.time)}` : ""}</time><b>{m.title}</b><span>{m.detail}</span></>; return <motion.li key={m.key} className={m.kind} initial={intro ? { opacity: 0, x: 24 } : false} animate={{ opacity: 1, x: 0 }} transition={{ ...springy, delay: intro ? Math.min(i * 0.05, 0.4) : 0 }}>{to ? <button onClick={() => open(to)}>{inner}</button> : inner}</motion.li>; })}
        {p.story.length === 0 && <li>Nothing yet. This is a new patient.</li>}</ol>
      {p.story.length > 8 && !more && <button className="btn ghost" onClick={() => setMore(true)}>Show all {p.story.length}</button>}
      {can("owner") && <><details className="fold"><summary>Who used this file</summary><ul className="log">{p.log.map((l) => <li key={l.id}><b>{l.who}</b> {l.what}, {dmy(l.at)} {l.at.slice(11)}</li>)}</ul></details>
        <details className="fold"><summary>This person's data</summary><div className="stack">
          <button className="btn ghost" onClick={async () => { const r = await app.do("patient.file", { id }); if (r) save(r.name, new Blob([r.html], { type: "text/html" })); }}>Export everything we hold</button>
          <Because ask="Remove the personal data" go="Remove for good" send={async (why) => { if (await app.do("patient.erase", { id, why })) app.close(); }}><p>This cannot be undone. Bills stay, without the name.</p></Because></div></details></>}
      {can("edit") && <button className="link" onClick={() => void app.do("patient.active", { id, on: !p.active })}>{p.active ? "Close this file" : "Open this file again"}</button>}
    </>
  );
}

const GENDER = [["F", "Female"], ["M", "Male"], ["X", "Other"]] as const;
/** New patient, a correction, or an enquiry that becomes a patient. */
export function PatientForm({ id, name, lead, done }: { id?: number; name?: string | undefined; lead?: { id: number; name: string; mobile: string; source: string } | undefined; done: (id: number) => void }) {
  const app = useApp(), { me, can } = app, old = useGet(id ? "patient" : null, { id }).data, [busy, run] = useSend();
  const [f, setF] = useState<Record<string, string>>({ name: lead?.name ?? name ?? "", mobile: lead?.mobile ?? "", source: lead?.source ?? "Walk-in" }), [notice, setNotice] = useState(false), [agreed, setAgreed] = useState(false), [ready, setReady] = useState(!id);
  useEffect(() => { if (id && old && !ready) { setF({ name: old.name, mobile: old.mobile ?? "", alt: old.alt ?? "", dob: old.dob ?? "", age: old.dob ? "" : String(old.age ?? ""), gender: old.gender, address: old.address ?? "", job: old.job ?? "", employer: old.employer ?? "", source: old.source ?? "", referrer: old.referrer ?? "", guardian: old.guardian ?? "", allergies: old.allergies.join(", "), history: old.history ?? "", concern: old.concern ?? "" }); setAgreed(Boolean(old.guardianOk)); setReady(true); } }, [old, id, ready]);
  const s = (k: string) => (v: string) => setF((o) => ({ ...o, [k]: v })), v = (k: string) => f[k] ?? "", num = digits(v("mobile")), twin = useGet(num.length === 10 && ready ? "patients" : null, { q: num, limit: 3 }).data?.list.filter((p) => p.id !== id && digits(p.mobile) === num) ?? [];
  const now = useNow().date, age = v("dob") ? Math.floor(daysFrom(v("dob"), now) / 365.25) : whole(v("age")), minor = age !== null && age < 18, chart = id ? Boolean(old?.writes) : can("clinical"), tenants = me.doctors.filter((d) => d.tenant), [tenant, setTenant] = useState("");
  if (!ready) return <Empty>One moment…</Empty>;
  const send = () => run(async () => {
    const input = { ...f, age: v("dob") ? null : whole(v("age")), agreed, notice, allergies: v("allergies").split(",").map((x) => x.trim()).filter(Boolean), ...(tenant ? { tenant: Number(tenant) } : {}) };
    const r = id ? await app.do("patient.edit", { ...input, id }) : lead ? await app.do("lead.convert", { ...input, id: lead.id }) : await app.do("patient.add", input);
    if (r) done(id ?? ("id" in r ? Number(r.id) : 0));
  });
  return (
    <Form title={id ? "Edit details" : lead ? `${lead.name} becomes a patient` : "New patient"} busy={busy} go={id ? "Save" : "Add patient"} send={send}>
      {!lead && <><Field label="Full name" value={v("name")} set={s("name")} /><Field label="Mobile, 10 digits" inputMode="tel" value={v("mobile")} set={s("mobile")} /></>}
      {twin.length > 0 && <p className="hush">{twin.map((t) => t.name).join(" and ")} {twin.length === 1 ? "uses" : "use"} this number too. That is fine for a family member.</p>}
      <div className="pair"><Field label="Age in years" inputMode="numeric" value={v("age")} set={(x) => setF((o) => ({ ...o, age: x, dob: "" }))} /><Field label="or date of birth" type="date" value={v("dob")} set={(x) => setF((o) => ({ ...o, dob: x, age: "" }))} /></div>
      <Chips from={GENDER} value={v("gender")} set={s("gender")} label="Gender" />
      {minor && <><Field label="Guardian's name" value={v("guardian")} set={s("guardian")} /><Tick on={agreed} set={setAgreed}>The guardian agrees</Tick></>}
      {chart && <><Field label="Allergies, with commas between" value={v("allergies")} set={s("allergies")} placeholder="For example Latex, Fragrance" /><Field label="Main concern" value={v("concern")} set={s("concern")} /></>}
      {!lead && <Choose label="How they heard of you" value={v("source")} set={s("source")} from={same(me.settings.sources)} />}
      {tenants.length > 0 && !id && !lead && can("money") && <Choose label="Patient of" value={tenant} set={setTenant} none={me.settings.clinic} from={tenants.map((d) => [String(d.id), d.short])} />}
      <details className="fold"><summary>More details</summary><div className="form"><Field label="Other mobile" inputMode="tel" value={v("alt")} set={s("alt")} /><Field label="Address" value={v("address")} set={s("address")} /><div className="pair"><Field label="Occupation" value={v("job")} set={s("job")} /><Field label="Employer" value={v("employer")} set={s("employer")} /></div><Field label="Referred by" value={v("referrer")} set={s("referrer")} />{chart && <Area label="Medical history" rows={3} value={v("history")} set={s("history")} />}</div></details>
      {!id && <Tick on={notice} set={setNotice}>Privacy notice given. <button type="button" className="link" onClick={() => app.open({ kind: "notice" })}>Read it</button></Tick>}
    </Form>
  );
}

// ---------- prescriptions ----------
const BLANK: RxLine = { type: "product", item: null, name: "", potency: "", form: "", dose: "", often: "", days: "" };
export function Rx({ patient, fix }: { patient: number; fix?: number | undefined }) {
  const app = useApp(), now = useNow().date, q = useGet("rxStart", { patient }), old = useGet(fix ? "rx" : null, { id: fix }).data, d = q.data, [lines, setLines] = useState<RxLine[]>([]), [f, setF] = useState({ complaint: "", diagnosis: "", notes: "", advice: "" }), [follow, setFollow] = useState(addDays(now, 14)), [ok, setOk] = useState(false), [name, setName] = useState<string | null>(null), [edit, setEdit] = useState<number | null>(null), [busy, run] = useSend(), took = useRef(false);
  useEffect(() => { if (old && !took.current) { took.current = true; setLines(old.lines); setF({ complaint: old.complaint, diagnosis: old.diagnosis, notes: old.notes, advice: old.advice }); if (old.follow && old.follow > now) setFollow(old.follow); } }, [old, now]);
  if (!d) return <Wait q={q}>{null}</Wait>;
  const warn = lines.flatMap((l) => (d.items.find((i) => i.id === l.item)?.warn ?? []).map((x) => `${l.name} contains ${x.toLowerCase()}. ${d.name} is allergic to it.`)), set = (n: number, over: Partial<RxLine>) => setLines((o) => o.map((l, k) => (k === n ? { ...l, ...over } : l)));
  const add = (i: (typeof d.items)[number]) => { setOk(false); setLines((o) => [...o, { type: i.kind === "Medicine" ? "homeo" : "product", item: i.id, name: i.name, potency: i.potency, form: i.form, dose: i.dose, often: "", days: "" }]); }, copy = (x: { lines: RxLine[]; advice: string }) => { setOk(false); setLines(x.lines.filter((l) => l.item === null || d.items.some((i) => i.id === l.item))); setF((o) => ({ ...o, advice: x.advice })); };
  return (
    <LayoutGroup>
      <h2>{fix ? `Correct the prescription of ${d.name}` : `Prescription for ${d.name}`}</h2><Allergy of={d.allergies} />
      {!d.ready && <p className="warn">Your degree and registration number are missing, so nothing can be finalised. The owner adds them in Team.</p>}
      {lines.length === 0 && (d.last || d.templates.length > 0) && <div className="chips">{d.last && <button onClick={() => d.last && copy(d.last)}>Repeat the last one</button>}{d.templates.map((t) => <button key={t.id} onClick={() => copy(t)}>{t.name}</button>)}</div>}
      <div data-part="Lines" className={`paper ${warn.length && !ok ? "alarm" : ""}`}><AnimatePresence initial={false}>{lines.map((l, n) => <motion.div layout key={`${l.item ?? "x"}${n}`} className="line">
        <button className="say" onClick={() => setEdit(edit === n ? null : n)} aria-expanded={edit === n}><b>{l.name || "New line"}{l.potency && !l.name.includes(l.potency) ? ` ${l.potency}` : ""}</b><span>{[l.dose, l.often, l.days].filter(Boolean).join(", ") || "Write how to use it"}</span></button><button className="out" onClick={() => { setLines((o) => o.filter((_, k) => k !== n)); setEdit(null); setOk(false); }} aria-label={`Remove ${l.name}`}><Icon n="close" size={18} /></button>
        {edit === n && <div className="form">{l.item === null && <Field label="Name" value={l.name} set={(v) => set(n, { name: v })} />}{l.type === "homeo" && <div className="pair"><Field label="Potency" value={l.potency} set={(v) => set(n, { potency: v })} /><Field label="Form" value={l.form} set={(v) => set(n, { form: v })} /></div>}<Field label={l.type === "homeo" ? "Dose" : "How to use it"} value={l.dose} set={(v) => set(n, { dose: v })} /><div className="pair"><Field label="How often" value={l.often} set={(v) => set(n, { often: v })} /><Field label="For how long" value={l.days} set={(v) => set(n, { days: v })} /></div></div>}</motion.div>)}</AnimatePresence>{lines.length === 0 && <p>Tap a medicine or product below. It drops in here.</p>}</div>
      {warn.length > 0 && <motion.div className="warn" role="alert" initial={{ x: 0 }} animate={{ x: [0, -10, 10, -6, 0] }}>{warn.map((w) => <p key={w}>{w}</p>)}<Tick on={ok} set={setOk}>I have checked this with the patient</Tick></motion.div>}
      {([["Medicine", "Homeopathy"], ["Retail", "Creams and products"]] as const).filter(([k]) => d.items.some((i) => i.kind === k)).map(([k, title]) => <div key={k}><h3>{title}</h3><div className="chips">{d.items.filter((i) => i.kind === k && !lines.some((l) => l.item === i.id)).map((i) => <button key={i.id} onClick={() => add(i)}>{i.name}</button>)}</div></div>)}
      <div className="chips"><button onClick={() => { setLines((o) => [...o, { ...BLANK, type: "product" }]); setEdit(lines.length); }}>Something not in stock</button>{d.homeo && <button onClick={() => { setLines((o) => [...o, { ...BLANK, type: "homeo" }]); setEdit(lines.length); }}>Other homeopathic medicine</button>}</div>
      <Field label="Complaint" value={f.complaint} set={(v) => setF({ ...f, complaint: v })} /><Field label="Diagnosis" value={f.diagnosis} set={(v) => setF({ ...f, diagnosis: v })} />
      <Area label="Advice to the patient" value={f.advice} set={(v) => setF({ ...f, advice: v })} /><Area label="Notes for the record, not printed" value={f.notes} set={(v) => setF({ ...f, notes: v })} />
      <h3>{follow ? `See again on ${dmy(follow)}` : "No follow-up"}</h3><Chips from={[[7, "1 week"], [14, "2 weeks"], [28, "4 weeks"], [0, "None"]] as const} value={follow ? daysFrom(now, follow) : 0} set={(n) => setFollow(n ? addDays(now, n) : "")} label="Follow-up" />
      <button className="btn" disabled={!lines.length || (warn.length > 0 && !ok) || !d.ready || busy} onClick={() => run(async () => { const r = await app.do("rx.make", { patient, lines, ...f, follow, checked: ok, ...(fix ? { fix } : {}) }); if (r) app.open({ kind: "rxview", id: r.id }); })}><Icon n="lock" size={20} />Finalise and lock</button>
      {name === null ? <button className="link" disabled={!lines.length} onClick={() => setName("")}>Keep as a template</button> : <form className="pair" onSubmit={(e) => { e.preventDefault(); void app.do("template.save", { name, lines, advice: f.advice }).then((r) => r && setName(null)); }}><Field label="Template name" value={name} set={setName} autoFocus /><button className="btn ghost">Save template</button></form>}
      <p className="hush">Signed by {d.signed}.{d.homeo ? "" : " Homeopathic medicines need a registered homeopath."}</p>
    </LayoutGroup>
  );
}
export function RxView({ id }: { id: number }) {
  const { open } = useApp(), q = useGet("rx", { id }), x = q.data;
  if (!x) return <Wait q={q}>{null}</Wait>;
  const paper = <div className="rxprint"><header><h1>{x.clinic.name}</h1><p>{[x.clinic.address, x.clinic.phone].filter(Boolean).join(", ")}</p></header><p><b>{x.signed}</b></p><hr /><p><b>{x.name}</b>, {x.no}{x.age !== null ? `, ${x.age} years` : ""}, {x.gender === "F" ? "female" : x.gender === "M" ? "male" : "other"}<br />Date: {dmy(x.at)}{x.allergies.length ? <><br /><b>Allergic to {x.allergies.join(", ").toLowerCase()}</b></> : null}</p>{x.diagnosis && <p>Diagnosis: {x.diagnosis}</p>}<ol>{x.lines.map((l, i) => <li key={i}><b>{l.name}{l.potency && !l.name.includes(l.potency) ? ` ${l.potency}` : ""}</b>{l.form && ` (${l.form.toLowerCase()})`}<br />{[l.dose, l.often, l.days].filter(Boolean).join(", ")}</li>)}</ol>{x.advice && <p><b>Advice</b><br />{x.advice}</p>}{x.follow && <p>Next visit: {dmy(x.follow)}</p>}<p className="sign">Signature</p><footer>Prescription {x.id}{x.version > 1 ? `, version ${x.version}` : ""}{x.replaced ? ". Replaced by a newer version" : ""}</footer></div>;
  return <><h2>Prescription</h2><div className="paper wide">{paper}</div>{x.replaced && <p className="warn">A newer version replaced this one.</p>}{x.notes && <p className="hush">Not printed: {x.notes}</p>}{x.checked && <p className="hush">Checked with the patient: {x.checked}</p>}
    <div className="two"><button className="btn" onClick={() => printPage(paper, "A5")}><Icon n="print" size={20} />Print A5</button><button className="btn ghost" onClick={() => printPage(paper, "A4")}>Print A4</button></div>
    {x.mine && <Open to={{ kind: "rx", patient: x.patient, fix: id }} icon="pen">Correct it as a new version</Open>}<button className="link" onClick={() => open({ kind: "person", id: x.patient })}>Open patient</button></>;
}

// ---------- the visit's own forms ----------
type Rec = Record<"area" | "energy" | "pulse" | "passes" | "shots" | "skin" | "adverse" | "note" | "next" | "operator", string>;
const SKINS = ["No reaction", "Mild redness", "Other reaction"] as const;
/** Staff log the session. The doctor sees the same form, checks it and finishes. */
export function Session({ id, finish }: { id: number; finish: boolean }) {
  const app = useApp(), q = useGet("visit", { id }), a = q.data, [r, setR] = useState<Rec | null>(null), [asked, setAsked] = useState(false), [item, setItem] = useState(""), [busy, run] = useSend(), shelf = useGet(!finish && app.can("session") ? "stock" : null).data?.filter((i) => i.kind === "Consumable") ?? [];
  useEffect(() => { if (a && !r) { const o = a.record as Record<string, string | number | null> | null, g = (k: string) => String(o?.[k] ?? ""), l = a.last as Record<string, string> | null; setR({ area: g("area"), energy: g("energy"), pulse: g("pulse"), passes: g("passes"), shots: g("shots"), skin: g("skin"), adverse: g("adverse"), note: g("note"), next: g("next"), operator: g("operator") || String(app.me.id) }); void l; } }, [a, r, app.me.id]);
  if (!a || !r) return <Wait q={q}>{null}</Wait>;
  if (a.status !== "inroom") return <><h2>{finish ? "Finish visit" : "Log session"}</h2><Empty>{a.status === "done" ? "This visit is finished." : "Start the visit first."}</Empty></>;
  const s = (k: keyof Rec) => (v: string) => setR({ ...r, [k]: v }), last = a.last as Record<string, string> | null, treat = a.treatment, bad = treat && !r.area.trim() ? "Write the body area." : treat && !r.skin ? "Choose how the skin reacted." : treat && r.skin === "Other reaction" && r.adverse.trim().length < 3 ? "Write what happened and what you did." : "";
  const input = { id, ...r, operator: treat ? Number(r.operator) : null, next: r.next || null };
  return (
    <Form title={finish ? `Finish ${a.name}` : `Session of ${a.name}`} busy={busy} go={finish ? "Finish visit" : "Save session"} send={() => { setAsked(true); if (!bad) return run(async () => { if (finish ? await app.do("visit.finish", input) : await app.do("session.log", input)) app.close(); }); }}>
      <p className="hush">{a.what} with {a.short}</p><Allergy of={a.allergies} />
      {treat && <>
        {last && !r.energy && !r.area && <button type="button" className="btn ghost" onClick={() => setR({ ...r, area: last["area"] ?? "", energy: last["energy"] ?? "", pulse: last["pulse"] ?? "", passes: last["passes"] ?? "", shots: last["shots"] ?? "" })}>Same settings as {dmy(last["date"] ?? "")}</button>}
        <Field label="Body area" value={r.area} set={s("area")} />
        <div className="pair"><Field label="Energy" value={r.energy} set={s("energy")} /><Field label="Pulse width" value={r.pulse} set={s("pulse")} /></div><div className="pair"><Field label="Passes" value={r.passes} set={s("passes")} /><Field label="Shots" value={r.shots} set={s("shots")} /></div>
        <Choose label="Done by" value={r.operator} set={s("operator")} from={a.team.map((t) => [String(t.id), t.name])} />
        <h3>How did the skin react?</h3><Chips from={same(SKINS)} value={r.skin as (typeof SKINS)[number]} set={s("skin")} label="Skin reaction" />
        {r.skin === "Other reaction" && <Area label="What happened, and what did you do?" value={r.adverse} set={s("adverse")} />}</>}
      <Area label={treat ? "Note (optional)" : "Note for the record (optional)"} value={r.note} set={s("note")} />
      {treat && <Field label="Next session (optional)" type="date" value={r.next} set={s("next")} />}
      {!finish && shelf.length > 0 && <div className="pair"><Choose label="Used from stock" value={item} set={setItem} none="Choose an item" from={shelf.map((i) => [String(i.id), `${i.name}, ${i.usable} left`])} /><button type="button" className="btn ghost" disabled={!item || busy} onClick={() => run(async () => { if (await app.do("session.use", { id, item: Number(item), qty: 1 })) setItem(""); })}>Use 1</button></div>}
      {a.used.length > 0 && <Empty>Used so far: {a.used.map((u) => `${u.qty} × ${u.name}`).join(", ")}</Empty>}
      {asked && bad && <p className="warn" role="alert">{bad}</p>}
      <p className="hush">{finish ? `${a.will}${a.uses.length ? ` Takes ${a.uses.map((u) => `${u.qty} × ${u.name}`).join(" and ")} from stock.` : ""}${a.mine ? "" : ` The record says ${app.me.name} wrote this for ${a.short}.`}` : `${a.short} checks this and finishes the visit.`}</p>
    </Form>
  );
}

/** Draws the signature as one line of points. It is stored as drawn, with the time and the text version. */
function Pad({ set }: { set: (path: string) => void }) {
  const [d, setD] = useState(""), on = useRef(false), box = useRef<SVGSVGElement>(null);
  const at = (e: PointerEvent) => { const r = box.current?.getBoundingClientRect(); return r ? `${(((e.clientX - r.left) / r.width) * 400).toFixed(1)} ${(((e.clientY - r.top) / r.height) * 160).toFixed(1)}` : "0 0"; };
  return <div className="pad"><svg ref={box} viewBox="0 0 400 160" role="img" aria-label="Sign here" onPointerDown={(e) => { on.current = true; e.currentTarget.setPointerCapture(e.pointerId); setD((o) => `${o}M${at(e)} `); }} onPointerMove={(e) => { if (on.current) setD((o) => `${o}L${at(e)} `); }} onPointerUp={() => { on.current = false; setD((o) => { set(o.trim()); return o; }); }}><path d="M24 128H376" className="rule" /><path d={d} /></svg><button type="button" className="link" onClick={() => { setD(""); set(""); }}>Clear</button></div>;
}
export function Consent({ from }: { from: Extract<Panel, { kind: "consent" }> }) {
  const app = useApp(), q = useGet("consentText", { patient: from.patient, kind: from.what, ...(from.service ? { service: from.service } : {}) }), t = q.data, [who, setWho] = useState<string | null>(null), [sig, setSig] = useState(""), [busy, run] = useSend(), signer = who ?? t?.signer ?? "";
  if (!t) return <Wait q={q}>{null}</Wait>;
  return (
    <Form title={`Consent: ${t.what}`} busy={busy} go="Save consent" off={sig.length < 20 || signer.trim().length < 3} send={() => run(async () => { if (await app.do("consent.sign", { patient: from.patient, kind: from.what, service: from.service ?? null, signer, signature: sig })) app.open(from.back ?? null); })}>
      <p className="hush">{t.patient}. Text version {t.version}.</p><p className="text">{t.body}</p>
      <Field label={t.minor ? "The guardian signs. Name" : "Who signs"} value={signer} set={setWho} />
      <div><h3>Signature</h3><Pad set={setSig} /></div>
      {from.what === "treatment" && <p className="hush">This covers the treatment only. Photos and offers need their own consent.</p>}
    </Form>
  );
}

// ---------- photos ----------
function Pic({ id, alt }: { id: number; alt: string }) { const { data } = useGet("photo", { id }); return data ? <img src={data.data} alt={alt} /> : <span className="hush">…</span>; }
interface Ph { id: number; date: string; area: string; angle: string; stage: string }
function Photos({ p, id }: { p: { photos: Ph[]; photoOk: boolean; writes: boolean }; id: number }) {
  const app = useApp(), [all, setAll] = useState(false);
  if (!p.photos.length && !p.writes) return null;
  return <div className="stack" data-part="Photos">{p.photos.length > 0 && <div className="shots">{(all ? p.photos : p.photos.slice(-4)).map((f) => <figure key={f.id}><Pic id={f.id} alt={`${f.stage}, ${f.area}`} /><figcaption>{f.stage}, {dmy(f.date)}</figcaption></figure>)}</div>}
    <div className="two">{p.photos.length > 1 && <Open to={{ kind: "compare", patient: id }}>Compare</Open>}{p.writes && (p.photoOk ? <Open to={{ kind: "photo", patient: id }} icon="camera">Add a photo</Open> : <button className="btn ghost" onClick={() => app.open({ kind: "consent", patient: id, what: "photo", back: { kind: "photo", patient: id } })}><Icon n="camera" size={20} />Consent for photos</button>)}{p.photos.length > 4 && !all && <button className="btn ghost" onClick={() => setAll(true)}>All {p.photos.length}</button>}</div></div>;
}
/** Makes the photo small enough to keep, and drops the place and camera data that phones hide in it. */
async function shrink(f: File): Promise<string> {
  const b = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  c.getContext("2d")?.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}
const ANGLES = ["Front", "Left side", "Right side", "Close up"] as const;
export function AddPhoto({ patient }: { patient: number }) {
  const app = useApp(), now = useNow().date, [data, setData] = useState(""), [area, setArea] = useState(""), [angle, setAngle] = useState<string>("Front"), [stage, setStage] = useState<string>("Before"), [date, setDate] = useState(now), [busy, run] = useSend();
  return (
    <Form title="Add a photo" busy={busy} go="Save photo" off={!data || area.trim().length < 2} send={() => run(async () => { if (await app.do("photo.add", { patient, data, area, angle, stage, date })) app.open({ kind: "person", id: patient }); })}>
      <label className="drop">{data ? <img src={data} alt="The chosen photo" /> : <><Icon n="camera" size={34} />Take or choose a photo</>}<input type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; if (f) void shrink(f).then(setData, () => app.tell("This file is not a photo the app can read.", true)); }} /></label>
      <Chips from={same(["Before", "After"] as const)} value={stage as "Before"} set={setStage} label="Before or after" /><Field label="Body area" value={area} set={setArea} /><h3>Angle</h3><Chips from={same(ANGLES)} value={angle as "Front"} set={setAngle} label="Angle" /><Field label="Taken on" type="date" value={date} set={setDate} />
    </Form>
  );
}
/** Two photos on top of each other. Slide to see the change. */
export function Compare({ patient }: { patient: number }) {
  const app = useApp(), p = useGet("patient", { id: patient }).data, list = p?.photos ?? [], [a, setA] = useState<number | null>(null), [b, setB] = useState<number | null>(null), [cut, setCut] = useState(50);
  const before = list.find((x) => x.id === a) ?? list.find((x) => x.stage === "Before") ?? list[0], after = list.find((x) => x.id === b) ?? [...list].reverse().find((x) => x.area === before?.area && x.id !== before?.id) ?? list.at(-1), opts = list.map((x) => [String(x.id), `${x.stage}, ${dmy(x.date)}, ${x.area}`] as const);
  if (!before || !after) return <Empty>There are no photos to compare.</Empty>;
  return <><h2>Compare photos</h2><div className="compare" style={{ "--cut": `${cut}%` } as React.CSSProperties}><Pic id={before.id} alt={`${before.stage}, ${dmy(before.date)}`} /><div className="top"><Pic id={after.id} alt={`${after.stage}, ${dmy(after.date)}`} /></div><i /></div>
    <input type="range" min={0} max={100} value={cut} aria-label="Slide between the two photos" onChange={(e) => setCut(Number(e.target.value))} />
    <div className="side"><figure><Pic id={before.id} alt="" /><figcaption>{before.stage}, {dmy(before.date)}</figcaption></figure><figure><Pic id={after.id} alt="" /><figcaption>{after.stage}, {dmy(after.date)}</figcaption></figure></div>
    <Choose label="First photo" value={String(before.id)} set={(v) => setA(Number(v))} from={opts} /><Choose label="Second photo" value={String(after.id)} set={(v) => setB(Number(v))} from={opts} />
    {p?.writes && <Because ask="Remove the second photo" go="Remove for good" send={(why) => app.do("photo.remove", { id: after.id, why })} />}<Open to={{ kind: "person", id: patient }}>Back to {p?.name ?? "the patient"}</Open></>;
}
export function Notice() {
  const { me, close } = useApp(), s = me.settings;
  return <><h2>Privacy notice</h2><div className="text"><p>{s.clinic} keeps your name, contact details, visits, bills, prescriptions, treatment records and, if you agree, photos.</p><p>We use them to treat you, to bill you and to meet the law. We do not sell them. Only people who need them for their work can open them, and the app writes down who did.</p><p>We keep medical records for at least {s.recordYears} years after your last visit. After that you can ask us to remove them.</p><p>You can ask to see, correct or get a copy of your data. You can withdraw a consent at any time. Messages about offers come only if you agree.</p><p>To ask or complain, talk to the clinic owner{s.phone ? ` or call ${s.phone}` : ""}. If we do not solve it, you can turn to the Data Protection Board of India.</p></div><button className="btn ghost" onClick={close}>Close</button><p className="hush">Sample wording. A lawyer should check it before real use.</p></>;
}
