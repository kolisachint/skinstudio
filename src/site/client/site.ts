import { clinic } from "../../content/clinic";
import { plain } from "../../content/sample";
import { clock, DAYS, nowAt, weekday } from "../../core/kit";
import { films } from "./films";
import { ONE, overlay, start as startOne } from "./one";

// What every page needs. The pages read well without any of this.
declare const PROTOTYPE: boolean;
const $ = <T extends Element>(q: string, at: ParentNode = document) => at.querySelector<T>(q), all = <T extends Element>(q: string, at: ParentNode = document) => [...at.querySelectorAll<T>(q)];
const keep = (k: string, v: string | null) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* the choice lasts until the page closes */ } };

/** Things that belong to the page on show. The one-page version calls this again for each page. */
function page(at: ParentNode): void {
  films(at); watchEnd(at);
  const now = nowAt(Date.now()), today = weekday(now.date), open = plain(clinic.open), close = plain(clinic.close), short = (m: number) => clock(m).replace(":00", "");
  for (const e of all("[data-open]", at)) {
    const shut = clinic.closed.includes(today), next = DAYS[(DAYS.indexOf(today) + 1) % 7] ?? "", then = clinic.closed.includes(next) ? DAYS[(DAYS.indexOf(today) + 2) % 7] : "tomorrow";
    e.textContent = shut || now.min >= close ? `Closed now. Open ${then} from ${short(open)}` : now.min < open ? `Opens today at ${short(open)}` : `Open now, until ${short(close)}`;
  }
  const chips = all<HTMLButtonElement>("[data-help]", at), cards = all<HTMLElement>("[data-cards] .card", at);
  for (const b of chips) b.onclick = () => {
    const swap = () => { const h = b.dataset["help"] ?? ""; for (const c of chips) c.setAttribute("aria-pressed", String(c === b)); for (const c of cards) c.hidden = Boolean(h) && !(c.dataset["helps"] ?? "").split("|").includes(h); cards[0]?.parentElement?.classList.toggle("few", Boolean(h)); cards[0]?.parentElement?.scrollTo({ left: 0 }); };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion:reduce)").matches) document.startViewTransition(swap); else swap();
  };
  for (const b of all<HTMLButtonElement>("[data-time]", at)) b.onclick = () => { for (const x of all("[data-time]", at)) x.setAttribute("aria-pressed", String(x === b)); for (const l of all<HTMLElement>("[data-when]", at)) l.hidden = l.dataset["when"] !== b.dataset["time"]; };
}

const bar = $<HTMLElement>(".bar"), burger = $<HTMLButtonElement>(".burger"), menu = (on: boolean) => { bar?.classList.toggle("open", on); if (burger) { burger.setAttribute("aria-expanded", String(on)); burger.textContent = on ? "Close" : "Menu"; } };
burger?.addEventListener("click", () => menu(!bar?.classList.contains("open")));
window.addEventListener("keydown", (e) => { if (e.key === "Escape") menu(false); });
const scrolled = () => document.body.classList.toggle("down", scrollY > 40);
// The floating button waits until the first screen has gone by, and steps aside where the page itself asks.
let past = false, asked = false;
const quick = () => document.body.classList.toggle("down2", past && !asked), ends = new IntersectionObserver((l) => { asked = l.some((e) => e.isIntersecting); quick(); });
const watchEnd = (at: ParentNode) => { ends.disconnect(); asked = false; for (const e of at.querySelectorAll(".end,.ask,.jobs,.tries,[data-page]")) ends.observe(e); };
addEventListener("scroll", () => { const p = scrollY > innerHeight * .8; if (p !== past) { past = p; quick(); } }, { passive: true });
addEventListener("scroll", scrolled, { passive: true }); scrolled();

if (PROTOTYPE) {
  // The strip on top: phone or desktop, light or dark, so the design can be reviewed on any device.
  const looks = $<HTMLElement>(".looks"), box = $<HTMLElement>(".looks div"), knob = $<HTMLButtonElement>(".looks>button"), root = document.documentElement;
  const wide = innerWidth >= 860 && !(root.dataset["wide"]);
  const mark = () => { const dark = root.dataset["theme"] ? root.dataset["theme"] === "dark" : matchMedia("(prefers-color-scheme:dark)").matches; for (const b of all<HTMLButtonElement>("[data-look]")) b.setAttribute("aria-pressed", String((b.dataset["look"] === "dark") === dark)); for (const b of all<HTMLButtonElement>("[data-view]:not([data-view=all])")) b.setAttribute("aria-pressed", String((b.dataset["view"] === "desktop") === (wide || Boolean(root.dataset["wide"])))); };
  mark();
  knob?.addEventListener("click", () => { if (box) box.hidden = !box.hidden; knob.setAttribute("aria-expanded", String(!box?.hidden)); });
  document.addEventListener("click", (e) => { if (box && !looks?.contains(e.target as Node)) box.hidden = true; });
  for (const b of all<HTMLButtonElement>("[data-look]")) b.onclick = () => { root.dataset["theme"] = b.dataset["look"] ?? ""; keep("look", b.dataset["look"] ?? null); mark(); };
  for (const b of all<HTMLButtonElement>("[data-view]")) b.onclick = () => {
    const v = b.dataset["view"] ?? ""; if (box) box.hidden = true;
    if (v === "all") overlay.all();
    else if (self === top && matchMedia("(pointer:coarse)").matches) { keep("view", v); location.reload(); }
    else if ((v === "desktop") !== (wide || Boolean(root.dataset["wide"]))) overlay.view(v as "phone" | "desktop");
  };
  if (window.name.startsWith("skin-view")) $(".proto")?.remove();
  else if (root.dataset["wide"] && innerWidth < 860) overlay.view("desktop");
}
if (ONE) startOne(page, () => menu(false)); else page(document);
// A page starts to load when a finger or a pointer comes near its link.
if (!ONE) { const seen = new Set<string>(); const near = (e: Event) => { const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]"); if (!a || a.origin !== location.origin || a.pathname === location.pathname || seen.has(a.pathname) || /\/app\/?$/.test(a.pathname)) return; seen.add(a.pathname); const l = document.createElement("link"); l.rel = "prefetch"; l.href = a.pathname; document.head.append(l); }; for (const k of ["pointerover", "touchstart"]) document.addEventListener(k, near, { passive: true }); }
