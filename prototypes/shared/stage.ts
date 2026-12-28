import { useEffect, useRef } from "react";

/** Screen names to quote in feedback. The three prototypes and the viewer share this list. */
export const SCREENS = [
  ["today", "Today"], ["visit", "Visit"], ["diary", "Diary"], ["book", "Book a visit"], ["patients", "Patients"], ["patient", "Patient"],
  ["prescription", "Prescription"], ["money", "Money"], ["pay", "Take payment"], ["stock", "Stock"], ["item", "Stock item"],
] as const;
export type Screen = (typeof SCREENS)[number][0];
const known = (x: unknown): x is Screen => SCREENS.some(([k]) => k === x);

/**
 * Links an app to the viewer around it. The viewer sets the theme, the device, the labels and the screen;
 * the app tells the viewer which screen is open. Alone in a tab, none of this runs.
 */
export function useStage(at: Screen, show: (s: Screen) => void) {
  const latest = useRef(show);
  latest.current = show;
  const quiet = useRef(0);
  useEffect(() => {
    if (window.parent === window) return;
    const hear = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      const m = e.data as { ss?: string; theme?: string; device?: string; labels?: boolean; screen?: string };
      if (m?.ss !== "set") return;
      const root = document.documentElement;
      if (m.theme) root.dataset["theme"] = m.theme === "dark" ? "dark" : "light";
      if (m.device) root.dataset["device"] = m.device;
      if (m.labels !== undefined) root.classList.toggle("labels", m.labels);
      if (known(m.screen)) { quiet.current = Date.now() + 700; latest.current(m.screen); }
    };
    window.addEventListener("message", hear);
    window.parent.postMessage({ ss: "ready" }, "*");
    return () => window.removeEventListener("message", hear);
  }, []);
  useEffect(() => {
    if (window.parent !== window && Date.now() > quiet.current) window.parent.postMessage({ ss: "at", screen: at }, "*");
  }, [at]);
}
