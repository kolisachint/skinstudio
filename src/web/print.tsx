import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { announce, line } from "./client";

/** Prints one sheet and nothing else of the screen. */
export function printPage(sheet: ReactNode, size: "A4" | "A5"): void {
  if (line.paper) { announce(line.paper); return; }
  const box = document.createElement("div"), css = document.createElement("style");
  box.className = "sheet"; css.textContent = `@page{size:${size};margin:${size === "A5" ? 11 : 16}mm}`;
  document.head.append(css); document.body.append(box);
  const root = createRoot(box);
  flushSync(() => root.render(sheet));
  const end = () => { root.unmount(); box.remove(); css.remove(); window.removeEventListener("afterprint", end); };
  window.addEventListener("afterprint", end);
  window.print();
  // Some phones never say that printing ended.
  setTimeout(end, 60_000);
}
