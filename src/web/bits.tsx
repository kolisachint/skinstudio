import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { addDays, clock, daysFrom, digits, dmy, initials, inr, isDate, type Now, plural, weekday } from "../core/kit";
import { type Panel, useApp, useGet, useNow } from "./client";
import { Icon, type IconName } from "./icons";

// The small parts every screen is made of.

export const springy = { type: "spring", stiffness: 260, damping: 24, mass: 0.9 } as const;
export const fine = matchMedia("(pointer: fine)").matches;
/** Whether the screen is as narrow as a phone, also after it was turned. */
export function useNarrow(): boolean {
  const [n, set] = useState(() => matchMedia("(max-width:759px)").matches);
  useEffect(() => { const q = matchMedia("(max-width:759px)"), f = () => set(q.matches); q.addEventListener("change", f); return () => q.removeEventListener("change", f); }, []);
  return n;
}
export const first = (name: string): string => name.replace(/^Dr\.? /, "").split(" ")[0] ?? name;

/** What the team calls a person: Dr. Rohan, Kavita. */
export const called = (name: string): string => /^Dr\. \S+/.exec(name)?.[0] ?? name.split(" ")[0] ?? name;
/** The time of day in a moment that the server wrote down. */
export const minute = (at: string): number => Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));
export function ago(at: string, now: Now): string {
  const d = daysFrom(at.slice(0, 10), now.date), m = d * 1440 + now.min - minute(at);
  return m < 1 ? "just now" : m < 60 ? `${plural(m, "minute")} ago` : d === 0 ? `${plural(Math.floor(m / 60), "hour")} ago` : `${d === 1 ? "yesterday" : dmy(at)}, ${clock(minute(at))}`;
}

/** A number that counts to its new value, so a change is seen and not missed. */
export function Count({ value, money = false }: { value: number; money?: boolean }) {
  const still = useReducedMotion() || useApp().me.motion === "still", v = useMotionValue(value), text = useTransform(v, (x) => (money ? inr(Math.abs(x - value) < 1 ? value : Math.round(x / 100) * 100) : String(Math.round(x))));
  useEffect(() => {
    if (still) { v.set(value); return; }
    const c = animate(v, value, { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] });
    return () => c.stop();
  }, [value, still, v]);
  return <motion.span className="count">{text}</motion.span>;
}
export function Face({ name, tone, flag = false, big = false }: { name: string; tone?: string | undefined; flag?: boolean; big?: boolean }) {
  return <span className={`face ${big ? "xl" : ""} ${tone ? `tone-${tone}` : ""}`}>{initials(name)}{flag && <i className="flag" title="Has an allergy" />}</span>;
}
// A panel can open while the one before it still slides away, so count them. When the last one closes, the focus goes back to where the first was opened.
let held = 0, origin: HTMLElement | null = null, front: HTMLElement | null = null;
export function Drawer({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null), shut = useRef(close), [wide] = useState(() => matchMedia("(min-width: 760px)").matches);
  shut.current = close;
  useEffect(() => {
    const el = ref.current;
    front = el;
    if (!held) origin = document.activeElement as HTMLElement | null;
    el?.focus({ preventScroll: true });
    // A panel is called by its heading, which may come a moment later.
    const name = () => el?.setAttribute("aria-label", el.querySelector("h2")?.textContent || "Details"), see = new MutationObserver(name);
    name(); if (el) see.observe(el, { childList: true, subtree: true, characterData: true });
    const key = (e: KeyboardEvent) => {
      // The one that slides away listens no longer.
      if (front !== el) return;
      if (e.key === "Escape") { e.stopPropagation(); shut.current(); return; }
      if (e.key !== "Tab" || !el) return;
      // The messages on top belong to the round too, so that Undo can be reached without a mouse.
      const over = document.querySelector<HTMLElement>(".toasts"), what = "button:not(:disabled),input,select,textarea,a[href],summary", all = [el, over].flatMap((x) => [...(x?.querySelectorAll<HTMLElement>(what) ?? [])]).filter((x) => x.tabIndex !== -1 && (x.checkVisibility?.() ?? x.offsetParent !== null)), a = all[0], z = all.at(-1);
      if (!a || !z) return;
      // What had the focus is gone, for example an answered request.
      if (!el.contains(document.activeElement) && !over?.contains(document.activeElement)) { e.preventDefault(); a.focus(); return; }
      if (e.shiftKey && (document.activeElement === a || document.activeElement === el)) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key);
    held++; document.documentElement.classList.add("held");
    return () => { document.removeEventListener("keydown", key); see.disconnect(); if (--held) return; document.documentElement.classList.remove("held"); 
      // Without the button that opened it, the page's heading is the best place to go on.
      for (const to of [origin?.isConnected ? origin : null, document.querySelector<HTMLElement>("main h1")]) if (document.activeElement === document.body) to?.focus({ preventScroll: true }); };
  }, []);
  return (
    <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" className="drawer" initial={wide ? { x: "105%" } : { y: "105%" }} animate={wide ? { x: 0 } : { y: 0 }} exit={wide ? { x: "105%" } : { y: "105%" }}>
        <button className="x" onClick={close} aria-label="Close"><Icon n="close" /></button>{children}
      </motion.div>
    </motion.div>
  );
}
/** Shows the content once it is here, or says why it is not. */
export function Wait({ q, children }: { q: { data: unknown; error: string | null }; children: ReactNode }) {
  return q.data !== undefined ? children : q.error ? <p className="hush" role="alert">{q.error}</p> : <p className="hush wait" role="status">One moment…</p>;
}
export function Chips<T extends string | number>({ from, value, set, label }: { from: readonly (readonly [T, ReactNode])[]; value: T | null | readonly T[]; set: (v: T) => void; label: string }) {
  return <div className="chips" role="group" aria-label={label}>{from.map(([k, t]) => <button type="button" key={k} aria-pressed={Array.isArray(value) ? value.includes(k) : value === k} onClick={() => set(k)}>{t}</button>)}</div>;
}
export const same = <T extends string>(from: readonly T[]): (readonly [T, T])[] => from.map((x) => [x, x] as const);
let made = 0;
export function useFresh(): string { return useState(() => `day${++made}`)[0]; }
/** A day as it is said: Wednesday, 30 December 2026. */
const spoken = (d: string): string => `${weekday(d)}, ${new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;
/** A strip of days around the chosen one, and a way to jump to any other. */
export function Days({ value, set, back = 0, ahead = 7, any = true }: { value: string; set: (d: string) => void; back?: number; ahead?: number; any?: boolean }) {
  const { me } = useApp(), today = useNow().date, id = useFresh(), closed = me.settings.closed;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = strip.current, on = el?.querySelector<HTMLElement>("[aria-pressed=true]"); if (el && on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2; }, [value]);
  const from = value >= addDays(today, -back) && value <= addDays(today, ahead) ? addDays(today, -back) : addDays(value, -Math.floor(back / 2));
  const days = Array.from({ length: back + ahead + 1 }, (_, i) => addDays(from, i)).filter((d) => !closed.includes(weekday(d)) || d === value);
  return (
    <div className="when"><div className="days" ref={strip}>{days.map((x) => <button type="button" key={x} aria-pressed={x === value} aria-label={`${x === today ? "Today, " : ""}${spoken(x)}`} onClick={() => set(x)}>{x === value && <motion.i layoutId={id} className="blob" />}<span>{x === today ? "Today" : weekday(x).slice(0, 3)}</span><b>{x.slice(8)}</b></button>)}</div>
      {any && <span className="cal solo"><Icon n="diary" /><input type="date" aria-label="Choose any day" value={value} onChange={(e) => isDate(e.target.value) && set(e.target.value)} /></span>}</div>
  );
}
/** A date as DD-MM-YYYY on every device, typed or picked. The value stays YYYY-MM-DD. */
export function DateBox({ value, set, label, min, max }: { value: string; set: (v: string) => void; label?: string | undefined; min?: string; max?: string }) {
  const [text, setText] = useState<string | null>(null);
  const type = (s: string) => { const d = digits(s).slice(0, 8), t = [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("-"), iso = `${d.slice(4)}-${d.slice(2, 4)}-${d.slice(0, 2)}`; setText(t); if (isDate(iso)) set(iso); else if (!d) set(""); };
  return <span className="date"><input inputMode="numeric" autoComplete="off" placeholder="DD-MM-YYYY" aria-label={label} value={text ?? (value ? dmy(value) : "")} onChange={(e) => type(e.target.value)} onBlur={() => setText(null)} /><span className="cal"><Icon n="diary" size={20} /><input type="date" tabIndex={-1} aria-hidden="true" value={value} min={min} max={max} onChange={(e) => { setText(null); set(e.target.value); }} /></span></span>;
}
export function Field({ label, value, set, hint, ...rest }: { label: string; value: string; set: (v: string) => void; hint?: string; type?: string; inputMode?: "numeric" | "decimal" | "tel"; placeholder?: string; list?: string; autoFocus?: boolean; autoComplete?: string }) {
  if (rest.type === "date") return <label>{label}<DateBox value={value} set={set} />{hint && <small>{hint}</small>}</label>;
  return <label>{label}<input autoComplete="off" {...rest} value={value} onChange={(e) => set(e.target.value)} />{hint && <small>{hint}</small>}</label>;
}
export function Area({ label, value, set, rows = 2, hint, auto = false }: { label: string; value: string; set: (v: string) => void; rows?: number; hint?: string; auto?: boolean }) {
  return <label>{label}<textarea rows={rows} autoFocus={auto} value={value} onChange={(e) => set(e.target.value)} />{hint && <small>{hint}</small>}</label>;
}
export function Tick({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) { return <label className="tick"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{children}</span></label>; }
export function Choose({ label, value, set, from, none }: { label: string; value: string; set: (v: string) => void; from: readonly (readonly [string, string])[]; none?: string }) {
  return <label>{label}<select value={value} onChange={(e) => set(e.target.value)}>{none !== undefined && <option value="">{none}</option>}{from.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>;
}
/** Rupees as typed, in paise. Anything unclear is null. */
export const paise = (s: string): number | null => { const t = s.replace(/[,₹\s]/g, ""); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null; };
export const whole = (s: string): number | null => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null);
export const rupees = (p: number): string => String(p / 100);
/** "18" or "2.5" percent, in hundredths. Empty means nobody has set it. */
export const percent = (s: string): number | null => { const t = s.replace("%", "").trim(); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null; };
export function Form({ title, children, send, go, busy, extra, off = false }: { title?: string; children: ReactNode; send: () => unknown; go: string; busy: boolean; extra?: ReactNode; off?: boolean }) {
  return <form className="form" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (!busy && !off) void send(); }}>{title && <h2>{title}</h2>}{children}<div className="acts"><button className="btn" disabled={busy || off}>{go}</button>{extra}</div></form>;
}
/** Asks for a reason before a step that cannot be taken back. */
export function Because({ ask, go, send, children, off = false, label = "Reason", keep = "Keep it", main = false, of }: { ask: string; go: string; send: (why: string) => Promise<unknown>; children?: ReactNode; off?: boolean; label?: string; keep?: string; main?: boolean; of?: string }) {
  const [why, set] = useState<string | null>(null), [busy, run] = useState(false);
  if (why === null) return <button type="button" className={main ? "btn" : "btn ghost"} aria-label={of && `${ask}: ${of}`} onClick={() => set("")}>{ask}</button>;
  return <form className="warn" onSubmit={(e) => { e.preventDefault(); if (busy) return; run(true); void send(why).finally(() => run(false)); }}>{children}<label>{label}<input autoFocus value={why} onChange={(e) => set(e.target.value)} /></label><div className="acts"><button className="btn" disabled={why.trim().length < 3 || busy || off}>{go}</button><button type="button" className="btn ghost" onClick={() => set(null)}>{keep}</button></div></form>;
}
/** Finds a patient by name, mobile or number, and offers to add a new one. */
export function Who({ id, set, fresh }: { id: number | null; set: (id: number | null, name: string) => void; fresh?: (name: string) => void }) {
  const [q, setQ] = useState(""), got = useGet("patients", { q: id === null ? q : "", limit: 6 }), me = useGet(id === null ? null : "patient", { id });
  if (id !== null) return <motion.button type="button" className="picked" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={() => { setQ(""); set(null, ""); }}><Face name={me.data?.name ?? ""} flag={Boolean(me.data?.allergies.length)} /><b>{me.data?.name ?? "…"}</b><span>Change</span></motion.button>;
  return (
    <div className="stack"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, mobile or ID" aria-label="Find a patient by name, mobile or ID" autoComplete="off" />
      <div className="picks">{got.data?.list.map((p) => <button type="button" key={p.id} onClick={() => set(p.id, p.name)}><Face name={p.name} flag={p.flag} /><b>{p.name}</b><span>{p.mobile}</span></button>)}{got.data?.list.length === 0 && <p className="hush">No patient matches “{q}”.</p>}</div>
      {fresh && <button type="button" className="btn ghost" onClick={() => fresh(digits(q).length > 4 ? "" : q)}><Icon n="plus" size={20} />New patient</button>}</div>
  );
}
export function Allergy({ of }: { of: string[] }) { return of.length ? <p className="allergy"><Icon n="alert" size={20} />Allergic to {of.join(" and ").toLowerCase()}</p> : null; }
export function Open({ to, children, icon, quiet = true }: { to: Panel; children: ReactNode; icon?: IconName; quiet?: boolean }) { const { open } = useApp(); return <button type="button" className={`btn ${quiet ? "ghost" : ""}`} onClick={() => open(to)}>{icon && <Icon n={icon} size={20} />}{children}</button>; }
/** The way back to the panel that opened this one. */
export function Back({ to, quiet = true }: { to: Panel | undefined; quiet?: boolean }) { return to ? <Open to={to} quiet={quiet}>{to.kind === "desk" ? "Back to the desk" : "Back"}</Open> : null; }
/** What is needed less often stands behind one tap. */
export function More({ say, children }: { say: string; children: ReactNode }) { return <details className="fold"><summary>{say}</summary><div className="stack">{children}</div></details>; }
export function Empty({ children }: { children: ReactNode }) { return <p className="hush">{children}</p>; }
export { AnimatePresence };
/** Shows the text the receiver will get, and opens WhatsApp with it. Nothing goes out by itself. */
export const waLink = (mobile: string, text: string): string => `https://wa.me/${digits(mobile).length === 10 ? "91" : ""}${digits(mobile)}?text=${encodeURIComponent(text)}`;
