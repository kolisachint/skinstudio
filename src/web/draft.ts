import { useState } from "react";
import { useApp } from "./client";

// What someone typed stays until it is saved, also when another panel opens in between. It lives only in this open page, and goes when someone else signs in.

const kept = new Map<string, unknown>();
let whose = 0;
/** Like useState, for the text of one form. `clear` forgets it after saving. `was` says that the text is from before. */
export function useDraft<T>(key: string, start: T): { v: T; set: (x: T | ((o: T) => T), keep?: boolean) => void; clear: () => void; was: boolean } {
  const { me } = useApp();
  if (whose !== me.id) { kept.clear(); whose = me.id; }
  const [v, put] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : start)), [was, setWas] = useState(() => kept.has(key));
  return { v, was, set: (x, keep = true) => put((o) => { const n = typeof x === "function" ? (x as (o: T) => T)(o) : x; if (keep) kept.set(key, n); return n; }), clear: () => { kept.delete(key); setWas(false); put(start); } };
}
