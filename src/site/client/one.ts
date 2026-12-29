// The version where the whole website is one page, for places like claude.ai that show a single file. It also holds the frames for "phone" and "desktop".
declare const ONE_PAGE: boolean;
export const ONE = ONE_PAGE;
type Kept = { stamp: string; day: string; bytes: Uint8Array };
let kept: Kept | null = null;
const asks: object[] = [];
export const leaveAsk = (a: object): void => { try { localStorage.setItem("skin-requests", JSON.stringify([...JSON.parse(localStorage.getItem("skin-requests") ?? "[]") as object[], a])); } catch { asks.push(a); } };

function frame(kind: string, src: string, words: string): HTMLElement {
  document.querySelector(".over")?.remove();
  const o = document.createElement("div"), top = document.createElement("div"), p = document.createElement("p"), x = document.createElement("button"), stage = document.createElement("div"), f = document.createElement("iframe");
  o.className = `over ${kind}`; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", words); stage.className = "stage"; p.textContent = words; x.textContent = "Back to the website"; x.type = "button"; f.title = words; f.src = src; if (kind) f.name = "skin-view";
  const shut = () => { o.remove(); document.documentElement.style.overflow = ""; delete document.documentElement.dataset["wide"]; };
  x.onclick = shut; top.append(p, x); stage.append(f); o.append(top, stage); document.body.append(o); document.documentElement.style.overflow = "hidden"; x.focus();
  if (kind === "desk-view") { const fit = () => { const s = stage.clientWidth / 1280; f.style.transform = `scale(${s})`; f.style.height = `${stage.clientHeight / s}px`; }; fit(); new ResizeObserver(fit).observe(stage); x.textContent = "Phone version"; }
  return o;
}
const VIEWS = [["desktop", "light"], ["phone", "light"], ["desktop", "dark"], ["phone", "dark"]] as const;
/** Phone and desktop, light and dark, on one sheet. */
export function sheet(stage: HTMLElement, src: string): void {
  stage.replaceChildren(...VIEWS.map(([v, look]) => { const box = document.createElement("figure"), f = document.createElement("iframe"), c = document.createElement("figcaption"); box.className = `v-${v}`; f.name = `skin-view:${look}`; f.src = src; f.title = `${v}, ${look}`; c.textContent = `${v === "phone" ? "Phone" : "Desktop"}, ${look}`; box.append(f, c); return box; }));
}
export const overlay = {
  all() { const o = frame("four-view", "about:blank", "Phone and desktop, light and dark"), stage = o.querySelector<HTMLElement>(".stage"); if (stage) sheet(stage, ONE ? `view.html${location.hash}` : `${location.pathname}?view${location.hash}`); },
  view(v: "phone" | "desktop") { const h = location.hash; frame(v === "phone" ? "phone-view" : "desk-view", ONE ? `view.html${h}` : `${location.pathname}?view${h}`, v === "phone" ? "As on a phone" : "As on a desktop"); },
  door(page: "app" | "my", hash: string) { frame("", `${page}.html#${hash}`, page === "app" ? "The clinic's app, with made-up people" : "What the patient sees"); },
};
/** The app and the patient's page run in frames of their own. Where the browser stores nothing for them, this page keeps their data in memory. */
function hear(e: MessageEvent): void {
  const f = document.querySelector<HTMLIFrameElement>(".over iframe"), d = e.data as { skin?: string; id?: number; what?: string; kept?: Kept; page?: "my"; key?: string };
  if (!f || e.source !== f.contentWindow || !d) return;
  if (d.skin === "ask") { if (d.what === "save" && d.kept) kept = d.kept; f.contentWindow?.postMessage({ skin: "answer", id: d.id, value: d.what === "load" ? { kept, asks: asks.splice(0) } : true }, "*"); }
  if (d.skin === "open" && d.page === "my" && d.key) overlay.door("my", d.key);
}
export function start(page: (at: ParentNode) => void, moved: () => void): void {
  addEventListener("message", hear);
  const main = document.querySelector("main") as HTMLElement, sheets = new Map([...document.querySelectorAll<HTMLTemplateElement>("template[data-page]")].map((t) => [t.dataset["page"] ?? "", t]));
  let shown = "home";
  const show = () => {
    const h = location.hash.slice(1), id = sheets.has(h) ? h : [...sheets.keys()].find((k) => h.startsWith(`${k}-at-`)) ?? (h && document.getElementById(h) ? shown : "home"), at = h.startsWith(`${id}-at-`) ? h.slice(id.length + 4) : "";
    const t = sheets.get(id);
    if (!t) return;
    const draw = () => { shown = id; main.replaceChildren(t.content.cloneNode(true)); document.body.className = t.dataset["class"] ?? ""; document.title = t.dataset["title"] ?? document.title; for (const a of document.querySelectorAll(".bar nav a")) { if (a.getAttribute("href") === `#${id}`) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); } page(main); dispatchEvent(new CustomEvent("page", { detail: { id, at } })); scrollTo({ top: 0, behavior: "instant" }); if (at) document.getElementById(at)?.scrollIntoView(); moved(); };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion:reduce)").matches && document.readyState === "complete") document.startViewTransition(draw); else draw();
  };
  addEventListener("hashchange", show); show();
  document.addEventListener("click", (e) => { const a = (e.target as Element).closest<HTMLAnchorElement>("[data-app],[data-key]"); if (!a) return; e.preventDefault(); const k = a.dataset["key"]; if (k) overlay.door("my", k); else overlay.door("app", a.dataset["app"] ?? ""); });
}
