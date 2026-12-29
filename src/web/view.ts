// The app on another screen: the desktop size on a phone, or the phone size on a computer, for whoever wants to look at it.

type View = "phone" | "desktop";
const KEY = "view";
const read = (): string | null => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
const inside = window.name.startsWith("skin-view");
/** The size this person sees now. */
export const viewNow = (): View => (inside ? (innerWidth < 760 ? "phone" : "desktop") : innerWidth < 760 ? "phone" : "desktop");
/** Changes the size and starts the page again. */
export function show(v: View | null): void {
  try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch { /* this page may not keep anything */ }
  const at = inside ? window.parent : window;
  try { at.location.hash = location.hash; at.location.reload(); } catch { location.reload(); }
}
/** Some phones do not widen a page that asks for it. Then the app stands in a wide frame, made small enough to fit. Says whether it took over the page. */
export async function framed(): Promise<boolean> {
  if (inside || !/^http/.test(location.protocol)) return false;
  const want = read(), wide = document.documentElement.dataset["wide"] === "1";
  if (wide) for (let k = 0; k < 6 && innerWidth < 860; k++) await new Promise((r) => setTimeout(r, 40));
  const v: View | null = wide && innerWidth < 860 ? "desktop" : want === "phone" && innerWidth >= 760 && !matchMedia("(pointer: coarse)").matches ? "phone" : null;
  if (!v) return false;
  const root = document.getElementById("root") as HTMLElement, bar = document.createElement("p"), back = document.createElement("button"), stage = document.createElement("div"), f = document.createElement("iframe");
  document.body.classList.add("framed", v); bar.textContent = v === "desktop" ? "Desktop size" : "Phone size"; back.textContent = v === "desktop" ? "Back to phone size" : "Back to desktop size"; back.className = "btn small"; back.onclick = () => show(v === "desktop" ? "phone" : null);
  f.name = "skin-view"; f.title = `The clinic app, ${v} size`; f.src = location.href; f.allow = "camera; clipboard-write";
  const fit = () => { if (v === "phone") return; const s = stage.clientWidth / 1280; f.style.width = "1280px"; f.style.height = `${stage.clientHeight / s}px`; f.style.transform = `scale(${s})`; };
  bar.append(back); stage.append(f); root.replaceChildren(bar, stage); fit(); addEventListener("resize", fit);
  return true;
}
