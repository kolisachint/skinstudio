import { animate, useMotionValue, useReducedMotion, useTransform, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { inr } from "./format";

/** A number that counts to its new value, so a change is seen and not missed. */
export function Count({ value, money = false }: { value: number; money?: boolean }) {
  const still = useReducedMotion();
  const v = useMotionValue(value);
  const text = useTransform(v, (x) => (money ? inr(Math.round(x / 100) * 100) : String(Math.round(x))));
  useEffect(() => {
    if (still) { v.set(value); return; }
    const c = animate(v, value, { duration: 0.7, ease: [0.2, 0.8, 0.2, 1] });
    return () => c.stop();
  }, [value, still, v]);
  return <motion.span className="count">{text}</motion.span>;
}

/** Keeps the keyboard inside an open panel, closes it on Escape and hands focus back. */
export function usePanel(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); shut.current(); return; }
      if (e.key !== "Tab" || !el) return;
      const all = [...el.querySelectorAll<HTMLElement>("button:not(:disabled),input,select,textarea,a[href]")].filter((x) => x.offsetParent !== null);
      const first = all[0], last = all.at(-1);
      if (!first || !last) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, []);
  return ref;
}
