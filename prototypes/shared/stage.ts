import { useEffect, useRef } from "react";
import type { Id, Role, User } from "./types";
import { can } from "./clinic";

/** Screen names to quote in feedback. The three prototypes and the viewer share this list. */
export const SCREENS = [
  ["today", "Today"], ["visit", "Visit"], ["consent", "Get consent"], ["finish", "Finish visit"], ["diary", "Diary"], ["book", "Book a visit"], ["new", "New patient"],
  ["patients", "Patients"], ["patient", "Patient"], ["prescription", "Prescription"], ["money", "Money"], ["pay", "Take payment"], ["stock", "Stock"], ["item", "Stock item"],
] as const;
export type Screen = (typeof SCREENS)[number][0];
const known = (x: unknown): x is Screen => SCREENS.some(([k]) => k === x);

/** The screens each role has. The viewer greys out the rest. */
export function allowed(role: Role, x: Screen): boolean {
  if (x === "money" || x === "pay") return can(role, "money");
  if (x === "stock" || x === "item") return can(role, "stock");
  if (x === "finish" || x === "prescription") return can(role, "clinical");
  if (x === "consent") return role === "owner" || role === "doctor";
  return true;
}
/** The people each screen shows, so every role opens on a visit or patient of its own. */
export const EXAMPLE: Record<Role, { visit: Id; finish: Id; patient: Id; rx: Id }> = {
  owner: { visit: "t9", finish: "t7", patient: "p8", rx: "p7" },
  doctor: { visit: "t9", finish: "t7", patient: "p8", rx: "p8" },
  tenant: { visit: "t16", finish: "t15", patient: "p24", rx: "p24" },
  reception: { visit: "t10", finish: "", patient: "p8", rx: "" },
};
export const CONSENT_VISIT = "t10";

/**
 * Links an app to the viewer around it. The viewer sets the person, theme, device, labels and screen;
 * the app tells the viewer which screen is open and who is signed in. Alone in a tab, none of this runs.
 */
export function useStage(at: Screen, me: User, show: (s: Screen, role: Role) => void, login: (id: Id) => void) {
  const latest = useRef({ show, login, me });
  latest.current = { show, login, me };
  const quiet = useRef(0);
  const next = useRef<Screen | null>(null);
  const open = (x: Screen, role: Role) => { quiet.current = Date.now() + 700; latest.current.show(allowed(role, x) ? x : "today", role); };
  useEffect(() => {
    if (window.parent === window) return;
    const hear = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      const m = e.data as { ss?: string; theme?: string; device?: string; labels?: boolean; screen?: string; user?: string };
      if (m?.ss !== "set") return;
      const root = document.documentElement;
      if (m.theme) root.dataset["theme"] = m.theme === "dark" ? "dark" : "light";
      if (m.device) root.dataset["device"] = m.device;
      if (m.labels !== undefined) root.classList.toggle("labels", m.labels);
      const x = known(m.screen) ? m.screen : null;
      // Sign the person in first. The screen opens once the app has that person's records.
      if (m.user && m.user !== latest.current.me.id) { next.current = x; latest.current.login(m.user); }
      else if (x) open(x, latest.current.me.role);
    };
    window.addEventListener("message", hear);
    window.parent.postMessage({ ss: "ready" }, "*");
    return () => window.removeEventListener("message", hear);
  }, []);
  useEffect(() => { if (next.current) { const x = next.current; next.current = null; open(x, me.role); } }, [me]);
  useEffect(() => {
    if (window.parent !== window && Date.now() > quiet.current) window.parent.postMessage({ ss: "at", screen: at, user: me.id }, "*");
  }, [at, me]);
}
