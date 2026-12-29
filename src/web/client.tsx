import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Acts, Gets, Out } from "../core/api";
import type { Right } from "../core/access";
import { type Now, nowAt } from "../core/kit";

import type { AskFrom } from "./asks";

// How the screens talk to the server. A screen asks by name, keeps what it got, and asks again when anyone changes something.

export class Refused extends Error { constructor(message: string, readonly code: number) { super(message); } }
/** The try-out page puts its own answer here, so the same screens run without a server. */
export interface Line { send(path: string, body: object, o?: { quiet?: boolean; headers?: Record<string, string>; raw?: Blob }): Promise<unknown>; listen(f: () => void, lost: () => void): () => void; local?: boolean; paper?: string | undefined; keep?(name: string, data: Blob): Promise<string>; download?(file: string): Promise<Blob> }
const wire: Line = {
  async send(path, body, o = {}) {
    let r: Response;
    try { r = await fetch(path, { method: "POST", headers: { "x-skin": "1", ...(o.raw ? {} : { "content-type": "application/json" }), ...(o.quiet ? { "x-quiet": "1" } : {}), ...o.headers }, body: o.raw ?? JSON.stringify(body) }); }
    catch { throw new Refused("The clinic server does not answer. Check the internet connection.", 0); }
    const v = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) throw new Refused(v.error ?? "Something went wrong. Try again.", r.status);
    return v;
  },
  listen(f, lost) {
    const s = new EventSource("/api/events");
    s.onmessage = f;
    // A lost line opens again by itself. Ask for everything once it is back.
    let down = false;
    s.onerror = () => { down = true; lost(); };
    s.onopen = () => { if (down) { down = false; f(); } };
    return () => s.close();
  },
};
export let line: Line = wire;
export const answerWith = (l: Line): void => { line = l; };

export type Me = Out<Gets["me"]>;
export interface Note { id: number; say: string; bad: boolean; undo?: number }
export type Panel =
  | { kind: "visit"; id: number } | { kind: "finish"; id: number } | { kind: "session"; id: number } | { kind: "consent"; patient: number; what: string; service?: number; back?: Panel }
  | { kind: "person"; id: number } | { kind: "edit"; id: number } | { kind: "new"; name?: string; then?: "book"; walkin?: boolean; service?: number } | { kind: "rx"; patient: number; fix?: number } | { kind: "rxview"; id: number } | { kind: "photo"; patient: number } | { kind: "compare"; patient: number }
  | { kind: "book"; who?: number; doctor?: number; date?: string; start?: number; walkin?: boolean; plan?: number; service?: number; back?: Panel } | { kind: "block"; doctor?: number; date?: string }
  | { kind: "bill"; id: string; back?: Panel } | { kind: "sell"; who?: number; item?: number } | { kind: "packsell"; who?: number } | { kind: "pack"; id: number; patient: number } | { kind: "advance"; patient: number }
  | { kind: "item"; id: number } | { kind: "stockin"; item?: number } | { kind: "itemedit"; id?: number }
  | { kind: "lead"; id?: number } | { kind: "convert"; id: number } | { kind: "message"; lead?: number; patient?: number; name: string; mobile: string } | { kind: "send" } | { kind: "call"; patient?: number } | { kind: "refer" } | { kind: "join"; who?: number }
  | { kind: "expense" } | { kind: "user"; id?: number } | { kind: "service"; id?: number } | { kind: "plan"; id?: number } | { kind: "memberplan"; id?: number } | { kind: "text"; id: number } | { kind: "template"; id?: number }
  | { kind: "you" } | { kind: "todo" }
  | { kind: "desk"; appt: number } | { kind: "confirm"; lead: number } | { kind: "late"; appt: number } | { kind: "unfinished" } | { kind: "outcome"; call: number } | { kind: "tomove"; doctor: number }
  | { kind: "next"; appt: number } | { kind: "asked"; patient: number } | { kind: "refuse"; appt: number } | { kind: "sendover"; patient: number } | AskFrom | { kind: "asks"; at?: number } | { kind: "closeday"; date: string } | { kind: "notice" } | { kind: "link"; patient: number; name: string; mobile: string; visit?: number; bill?: string; back?: Panel };
export interface App {
  me: Me; can(r: Right): boolean;
  /** Counts up each time something changed, here or on another device. */
  version: number;
  open(p: Panel | null): void; close(): void; go(v: string): void;
  do<K extends keyof Acts>(name: K, input?: object): Promise<Out<Acts[K]> | null>;
  /** For the steps that belong to the server itself, like backups. */
  post(path: string, input?: object, o?: { headers?: Record<string, string>; raw?: Blob }): Promise<Record<string, unknown> | null>;
  tell(say: string, bad?: boolean): void;
  /** Something from a colleague that cannot wait: a line on top, with a button that opens it. */
  ring(say: string, to: Panel): void;
  refresh(): void; leave(): void;
}
export const AppContext = createContext<App | null>(null);
export function useApp(): App { const a = useContext(AppContext); if (!a) throw new Error("No app"); return a; }

const kept = new Map<string, unknown>();
let age = 0;
/** Drops all that was read. An answer that is still on its way to the person before is not kept either. */
/** What people typed in open forms, see draft.ts. */
export const drafts = new Map<string, unknown>();
export const forget = (): void => { age++; kept.clear(); drafts.clear(); };
/** Reads one thing and keeps it fresh. `undefined` means it is on its way. */
export function useGet<K extends keyof Gets>(name: K | null, input: object = {}): { data: Out<Gets[K]> | undefined; error: string | null } {
  const app = useApp(), key = name ? `${name} ${JSON.stringify(input)}` : "", [, show] = useState(0), [bad, setBad] = useState<{ key: string; say: string } | null>(null), first = useRef("");
  useEffect(() => {
    if (!name) return;
    let on = true;
    const born = age;
    const quiet = first.current === key;
    first.current = key;
    line.send("/api/get", { name, input }, { quiet }).then((v) => { if (!on || born !== age) return; if (JSON.stringify(kept.get(key)) !== JSON.stringify(v)) kept.set(key, v); setBad(null); show((n) => n + 1); }, (e: Refused) => {
      if (!on) return;
      if (e.code === 401) { app.leave(); return; }
      // Gone, or no longer for this person: what was read before must not stay on the screen.
      if (e.code === 403 || e.code === 404) kept.delete(key);
      setBad({ key, say: e.message });
    });
    return () => { on = false; };
  }, [key, app.version]);
  return { data: kept.get(key) as Out<Gets[K]> | undefined, error: bad?.key === key ? bad.say : null };
}

/** The clinic's time, a little fresher than the last answer. */
export function useNow(): Now {
  const { me } = useApp(), ahead = useRef({ me, gap: me.now.ms - Date.now() }), [, tick] = useState(0);
  if (ahead.current.me !== me) ahead.current = { me, gap: me.now.ms - Date.now() };
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t); }, []);
  return nowAt(Date.now() + ahead.current.gap);
}
export function useSend(): [boolean, (f: () => Promise<unknown>) => Promise<void>] {
  const [busy, set] = useState(false), on = useRef(false);
  return [busy, useCallback(async (f) => { if (on.current) return; on.current = true; set(true); try { await f(); } finally { on.current = false; set(false); } }, [])];
}
/** A short message from code that has no screen of its own. */
export const announce = (say: string): void => { window.dispatchEvent(new CustomEvent("say", { detail: say })); };
export function save(name: string, data: Blob): void {
  if (line.keep) { void line.keep(name, data).then((say) => say && announce(say)); return; }
  const a = document.createElement("a"), url = URL.createObjectURL(data);
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const played = new Set<string>();
/** Decoration plays once for each page after signing in, and only for people who want full motion. */
export function useOnce(page: string): boolean {
  const { me } = useApp(), [yes] = useState(() => me.motion === "full" && !played.has(page));
  useEffect(() => { played.add(page); }, [page]);
  return yes;
}
export const replay = (): void => played.clear();
