import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Clinic, Id, User } from "./types";
import * as c from "./clinic";
import { makeSeed, USERS } from "./seed";

export interface Note { id: number; say: string; bad: boolean; undo: boolean }

/**
 * Stands in for the server. It holds the full records, runs every rule on them,
 * and hands the screens only what the signed-in person may see.
 */
export function useClinic() {
  const [full, setFull] = useState<Clinic>(() => makeSeed());
  const [me, setMe] = useState<User>(USERS[0]!);
  const [note, setNote] = useState<Note | null>(null);
  const before = useRef<{ s: Clinic; say: string } | null>(null);
  const now = useRef({ s: full, me });
  now.current = { s: full, me };
  const s = useMemo(() => c.viewFor(full, me), [full, me]);
  const tell = (say: string, bad = false, undo = false) => setNote({ id: Date.now(), say, bad, undo });
  const put = (n: Clinic) => { now.current = { ...now.current, s: n }; setFull(n); };

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.undo ? 7000 : 4500);
    return () => clearTimeout(t);
  }, [note]);

  /** Runs a rule. Returns true when it worked; a refusal is shown in words. */
  const act = useCallback((f: (s: Clinic, me: User) => c.Result, quiet = false): boolean => {
    const { s: was, me: who } = now.current;
    const r = f(was, who);
    if (r.ok) { before.current = r.undo ? { s: was, say: r.say } : null; put(r.s); }
    if (!quiet || !r.ok) tell(r.say, !r.ok, r.ok && r.undo);
    return r.ok;
  }, []);
  const undo = useCallback(() => {
    const b = before.current;
    if (!b) return;
    put(c.takeBack(now.current.s, b.s, b.say, now.current.me));
    before.current = null;
    tell("Undone");
  }, []);
  /** Another person signs in. They cannot undo what the last person did. */
  const login = useCallback((id: Id) => {
    const u = USERS.find((x) => x.id === id);
    if (!u || u.id === now.current.me.id) return;
    before.current = null;
    now.current = { ...now.current, me: u };
    setMe(u); setNote(null);
  }, []);
  const reset = useCallback(() => { before.current = null; put(makeSeed()); tell("The demo is back to the start"); }, []);
  const add = useCallback((f: c.NewPatient): Id | null => {
    const r = c.addPatient(now.current.s, f, now.current.me);
    if (!r.ok) { tell(r.say, true); return null; }
    before.current = null; put(r.s);
    return r.id;
  }, []);
  /** Notes in the record that this person opened a patient's file. */
  const saw = useCallback((id: Id) => { const n = c.opened(now.current.s, id, now.current.me); if (n !== now.current.s) put(n); }, []);

  return {
    s, me, role: me.role, login, act, undo, reset, note, tell, add, saw, hush: () => setNote(null),
    doctors: c.doctorsFor(me), rooms: c.roomsFor(me),
    free: (w: Omit<c.Wish, "start">, ignore?: Id) => c.freeTimes(full, w, ignore),
    clash: (w: c.Wish, ignore?: Id) => c.clash(full, w, ignore, me),
    warn: (item: Id, pid: Id) => c.saleWarning(full, item, pid, me),
    /** Medicines need a prescription, so only those people are offered. */
    buyers: (item: Id) => { const i = full.items.find((x) => x.id === item); return s.patients.filter((p) => i && !c.tenantPatient(p) && c.mayBuy(full, i, p.id)).sort((a, b) => a.name.localeCompare(b.name)); },
  };
}
export type Desk = ReturnType<typeof useClinic>;
