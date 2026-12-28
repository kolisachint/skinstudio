import { useCallback, useEffect, useRef, useState } from "react";
import type { Clinic, Role } from "./types";
import type { Result } from "./clinic";
import { makeSeed } from "./seed";

export interface Note { id: number; say: string; bad: boolean; undo: boolean }

/** State, one level of undo and the message that tells staff what just changed. */
export function useClinic() {
  const [s, setS] = useState<Clinic>(() => makeSeed());
  const [role, setRole] = useState<Role>("owner");
  const [note, setNote] = useState<Note | null>(null);
  const before = useRef<Clinic | null>(null);
  const now = useRef({ s, role });
  now.current = { s, role };

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.undo ? 7000 : 4500);
    return () => clearTimeout(t);
  }, [note]);

  /** Runs a rule. Returns true when it worked; a refusal is shown in words. */
  const act = useCallback((f: (s: Clinic, role: Role) => Result, quiet = false): boolean => {
    const r = f(now.current.s, now.current.role);
    if (r.ok) {
      before.current = now.current.s;
      now.current = { ...now.current, s: r.s };
      setS(r.s);
    }
    if (!quiet || !r.ok) setNote({ id: Date.now(), say: r.say, bad: !r.ok, undo: r.ok });
    return r.ok;
  }, []);
  const undo = useCallback(() => {
    if (!before.current) return;
    now.current = { ...now.current, s: before.current };
    setS(before.current);
    before.current = null;
    setNote({ id: Date.now(), say: "Undone", bad: false, undo: false });
  }, []);
  const reset = useCallback(() => { before.current = null; setS(makeSeed()); setNote({ id: Date.now(), say: "The demo is back to the start", bad: false, undo: false }); }, []);
  return { s, setS, role, setRole, act, undo, reset, note, hush: () => setNote(null) };
}
export type Desk = ReturnType<typeof useClinic>;
