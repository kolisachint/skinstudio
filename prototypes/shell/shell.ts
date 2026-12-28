import { allowed, type Screen, SCREENS } from "../shared/stage";
import { USERS } from "../shared/seed";
import { LATER } from "../shared/about";
import { CHALLENGES, SHEETS } from "./notes";
import { ACCESS, ACCESS_NOTE, CHOICES, RULES } from "./rules";

// The viewer: the same live app in a desktop and an iPhone frame, in light and dark, with a name for every screen.

declare const PROTOTYPE: string;
declare const FONTS: string;
type Device = "desktop" | "iphone" | "full";
type Theme = "light" | "dark";
const sheet = SHEETS[PROTOTYPE]!;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const VIEWS = [["auto", "Auto"], ["both", "Both"], ["desktop", "Desktop"], ["iphone", "iPhone"], ["full", "No frame"]] as const;
const THEMES = [["system", "System"], ["light", "Light"], ["dark", "Dark"], ["both", "Light + dark"]] as const;
// The strip behind the clock on the phone takes the colour at the top of each app.
const STATUS: Record<string, Record<Theme, [string, string, string]>> = {
  simple: { light: ["#351020", "#fff", "#351020"], dark: ["#33131f", "#ffe9e1", "#ffe9e1"] },
  animated: { light: ["#ffe6e6", "#2b0f2e", "#fff1f1"], dark: ["#28102b", "#fff1f1", "#fff1f1"] },
  professional: { light: ["#ffffff", "#15152e", "#ffffff"], dark: ["#11122a", "#eeeefb", "#eeeefb"] },
};
const ui = { view: "auto", theme: "system", screen: "today", user: "an", labels: false, notes: false };
interface Frame { device: Device; theme: Theme; el: HTMLElement; fit: HTMLElement; box: HTMLElement; frame: HTMLIFrameElement; at: string; user: string }
let frames: Frame[] = [];

const system = (): Theme => {
  const host = document.documentElement.dataset["theme"];
  return host === "dark" || (host !== "light" && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
};
const themes = (): Theme[] => (ui.theme === "both" ? ["light", "dark"] : [ui.theme === "system" ? system() : (ui.theme as Theme)]);
const narrow = () => innerWidth <= 820;
const person = (id: string) => USERS.find((u) => u.id === id) ?? USERS[0]!;
const has = (key: string, id = ui.user) => allowed(person(id).role, key as Screen);
const label = (key: string) => SCREENS.find((s) => s[0] === key)?.[1] ?? key;
function devices(): Device[] {
  if (ui.view === "both") return ["desktop", "iphone"];
  if (ui.view !== "auto") return [ui.view as Device];
  return narrow() ? ["iphone"] : ["desktop", "iphone"];
}

const text = (id: string) => $(id).textContent ?? "";
const page = (theme: Theme, device: Device) => `<!DOCTYPE html><html lang="en-IN" data-theme="${theme}" data-device="${device}"><head><meta charset="utf-8"><title>${sheet.name}</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${FONTS}" media="print" onload="this.media='all'"><style>${text("app-css")}</style></head><body><div id="root"></div><script type="module">${text("app-js")}<\/script></body></html>`;

function tell(f: Frame, more: object = {}) {
  f.frame.contentWindow?.postMessage({ ss: "set", theme: f.theme, device: f.device, labels: ui.labels, user: f.user, ...more }, "*");
}
function make(device: Device, theme: Theme): Frame {
  const el = document.createElement("div");
  el.className = device === "full" ? "frame all" : "frame";
  const [b, f, h] = STATUS[PROTOTYPE]![theme];
  const inner = device === "desktop" ? '<div class="shell mac"><div class="top"><i></i><i></i><i></i></div></div>'
    : device === "iphone" ? `<div class="shell phone" style="--b:${b};--f:${f};--h:${h}"><div class="status"><span>9:41</span><svg viewBox="0 0 72 14" fill="currentColor" aria-hidden="true"><rect y="9" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="7" rx="1"/><rect x="10" y="3" width="3" height="10" rx="1"/><rect x="15" width="3" height="13" rx="1"/><path d="M32 13 28.600 9.400a4.800 4.800 0 0 1 6.800 0zM24.200 5a11 11 0 0 1 15.600 0L38 6.800a8.500 8.500 0 0 0-12 0z"/><rect x="47" y="1.500" width="22" height="11" rx="3.500" fill="none" stroke="currentColor"/><rect x="49" y="3.500" width="18" height="7" rx="2"/></svg></div></div>`
    : '<div class="bare"></div>';
  el.innerHTML = `${device === "full" ? "" : "<p></p>"}<div class="fit">${inner}</div>`;
  const fit = el.querySelector<HTMLElement>(".fit")!, box = fit.firstElementChild as HTMLElement;
  if (theme === "dark") box.classList.add("dark");
  const frame = document.createElement("iframe");
  frame.title = `${sheet.name}, ${device}, ${theme}`;
  frame.srcdoc = page(theme, device);
  box.append(frame);
  return { device, theme, el, fit, box, frame, at: ui.screen, user: ui.user };
}
function name(f: Frame) {
  const p = f.el.querySelector("p");
  if (p) p.innerHTML = `<b>${sheet.name} / ${label(f.at)}</b>, ${person(f.user).name}, ${f.device === "iphone" ? "iPhone" : "desktop"}, ${f.theme}`;
}
/** Keeps frames that are still wanted, so a change of view does not lose what you did in them. */
function build() {
  const want = themes().flatMap((t) => devices().map((d) => [d, t] as const));
  const next = want.map(([d, t]) => frames.find((f) => f.device === d && f.theme === t) ?? make(d, t));
  const same = next.length === frames.length && next.every((f, i) => f === frames[i]);
  if (!same) {
    // A lone theme change recolours the open frame and keeps its state.
    if (next.length === frames.length && next.every((f, i) => f.device === frames[i]!.device)) {
      frames.forEach((f, i) => {
        f.theme = want[i]![1];
        f.box.classList.toggle("dark", f.theme === "dark");
        const [b, c, h] = STATUS[PROTOTYPE]![f.theme];
        f.box.style.cssText += `;--b:${b};--f:${c};--h:${h}`;
        tell(f);
      });
    } else {
      frames.filter((f) => !next.includes(f)).forEach((f) => f.el.remove());
      frames = next;
      frames.forEach((f, i) => { if ($("stage").children[i] !== f.el) $("stage").insertBefore(f.el, $("stage").children[i] ?? null); });
    }
  }
  paint();
}
function paint() {
  const st = $("stage"), full = ui.view === "full";
  st.classList.toggle("full", full);
  st.style.gridTemplateColumns = narrow() ? "auto" : `repeat(${devices().length}, auto)`;
  document.documentElement.dataset["shell"] = ui.theme === "both" ? system() : themes()[0];
  const size = { desktop: [1280, 800], iphone: [410, 864], full: [0, 0] } as const;
  const w = st.clientWidth - (narrow() ? 20 : 34), h = st.clientHeight - 38;
  const row = devices().reduce((t, d) => t + size[d][0], 0) + (devices().length - 1) * 40;
  const tall = Math.max(...devices().map((d) => size[d][1])) + 28;
  for (const f of frames) {
    name(f);
    if (full) { f.fit.style.cssText = "width:100%;height:100%"; f.box.style.transform = ""; continue; }
    const [fw, fh] = size[f.device];
    let k: number;
    if (!narrow()) {
      // Light and dark together: show all four frames at once when they stay readable.
      const each = h / tall / themes().length;
      k = Math.max(Math.min(1, w / row, each), Math.min(w / row, 0.46), 0.3);
    }
    else if (f.device === "desktop" && devices().length === 1) k = Math.max(w / fw, Math.min(0.62, h / fh)); // readable, drag sideways to see the rest
    else k = Math.min(1, w / fw, devices().length === 1 ? h / (fh + 28) : 1);
    f.box.style.transform = `scale(${k})`;
    f.fit.style.cssText = `width:${fw * k}px;height:${fh * k}px`;
  }
  document.querySelectorAll<HTMLElement>("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset["view"] === ui.view)));
  document.querySelectorAll<HTMLElement>("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset["themeSet"] === ui.theme)));
  $<HTMLSelectElement>("view-pick").value = ui.view;
  $<HTMLSelectElement>("theme-pick").value = ui.theme;
  $<HTMLSelectElement>("user").value = ui.user;
  for (const o of $<HTMLSelectElement>("screen").options) o.disabled = !has(o.value);
  $<HTMLSelectElement>("screen").value = ui.screen;
  $("labels").setAttribute("aria-pressed", String(ui.labels));
  $("open-notes").setAttribute("aria-pressed", String(ui.notes));
  $("notes").hidden = !ui.notes;
  document.querySelectorAll<HTMLElement>("[data-go]").forEach((b) => { b.setAttribute("aria-current", String(b.dataset["go"] === ui.screen)); (b as HTMLButtonElement).disabled = !has(b.dataset["go"] ?? ""); });
}
function go(screen: string) {
  if (!has(screen)) screen = "today";
  ui.screen = screen;
  for (const f of frames) { f.at = screen; f.user = ui.user; tell(f, { screen }); }
  try { history.replaceState(null, "", `#${screen}`); } catch { /* the page still works without a link to the screen */ }
  if (narrow()) ui.notes = false;
  paint();
}

/** Signs the same person in on every frame. A page that person does not have falls back to Today. */
function sign(id: string) { ui.user = person(id).id; go(ui.screen); }

$("user").innerHTML = USERS.map((u) => `<option value="${u.id}">${u.job}, ${u.name}</option>`).join("");
$("view").innerHTML = VIEWS.map(([k, t]) => `<button data-view="${k}">${t}</button>`).join("");
$("view-pick").innerHTML = VIEWS.map(([k, t]) => `<option value="${k}">${t}</option>`).join("");
$("theme").innerHTML = THEMES.map(([k, t]) => `<button data-theme-set="${k}">${t}</button>`).join("");
$("theme-pick").innerHTML = THEMES.map(([k, t]) => `<option value="${k}">${t}</option>`).join("");
$("screen").innerHTML = SCREENS.map(([k, t]) => `<option value="${k}">${t}</option>`).join("");
$("notes").innerHTML = `
<h2>${sheet.name}: ${sheet.line}</h2><p><b>Good at:</b> ${sheet.good}</p><p><b>Costs you:</b> ${sheet.cost}</p>
<h2>Screens</h2><p class="soft">Quote a name to ask for a change, like “${sheet.name} / Take payment, iPhone, dark”. Labels adds a name to each part: ${sheet.parts}.</p>
<ol class="names">${SCREENS.map(([k, t]) => `<li><button data-go="${k}">${t}</button></li>`).join("")}</ol>
<h2>Try this</h2><ol>${sheet.tries.map((t) => `<li>${t}</li>`).join("")}</ol>
<h2>Who sees what</h2><p class="soft">Choose a person at the top. Each frame then shows that person's app. ${ACCESS_NOTE}</p>
<table class="who"><thead><tr><th></th>${USERS.map((u) => `<th>${u.job}</th>`).join("")}</tr></thead><tbody>${ACCESS.map(([k, ...v]) => `<tr><th>${k}</th>${v.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table>
<h2>Rules that changed the design</h2>${RULES.map((x) => `<h3>${x.rule}</h3><p class="soft">${x.status}</p><p>${x.here}</p>`).join("")}<p class="soft">Product check, not legal advice. Sources are in docs/RULES.md in the repository.</p>
<h2>Your decisions</h2><ol>${CHOICES.map((x) => `<li><b>${x.q}</b> ${x.now}</li>`).join("")}</ol>
<h2>What to change in the spec</h2>${CHALLENGES.map((c, i) => `<h3>${i + 1}. ${c.title}</h3><p class="soft">Asked: ${c.spec}</p><p>${c.instead}</p><p class="here">${c.here}</p>`).join("")}
<h2>What is not here yet</h2><p>${LATER}</p><p>All people, numbers and prices are invented. Each frame keeps its own demo data. A reload starts again.</p>`;

document.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>("button");
  if (!t) return;
  if (t.dataset["view"]) { ui.view = t.dataset["view"]; build(); }
  else if (t.dataset["themeSet"]) { ui.theme = t.dataset["themeSet"]; build(); }
  else if (t.dataset["go"]) go(t.dataset["go"]);
  else if (t.id === "back" || t.id === "next") {
    const i = SCREENS.findIndex((s) => s[0] === ui.screen), n = SCREENS.length;
    let k = i;
    do k = (k + (t.id === "next" ? 1 : n - 1)) % n; while (!has(SCREENS[k]![0]));
    go(SCREENS[k]![0]);
  } else if (t.id === "labels") { ui.labels = !ui.labels; frames.forEach((f) => tell(f)); paint(); }
  else if (t.id === "open-notes") { ui.notes = !ui.notes; paint(); paint(); }
});
$("view-pick").addEventListener("change", (e) => { ui.view = (e.target as HTMLSelectElement).value; build(); });
$("theme-pick").addEventListener("change", (e) => { ui.theme = (e.target as HTMLSelectElement).value; build(); });
$("user").addEventListener("change", (e) => sign((e.target as HTMLSelectElement).value));
$("screen").addEventListener("change", (e) => go((e.target as HTMLSelectElement).value));
window.addEventListener("message", (e) => {
  const f = frames.find((x) => x.frame.contentWindow === e.source);
  if (!f) return;
  const m = e.data as { ss?: string; screen?: string; user?: string };
  if (m?.ss === "ready") tell(f, { screen: f.at });
  else if (m?.ss === "at" && SCREENS.some((s) => s[0] === m.screen)) { f.at = m.screen!; if (m.user) f.user = person(m.user).id; if (frames.length === 1) { ui.screen = f.at; ui.user = f.user; } paint(); }
});
let was = innerWidth;
window.addEventListener("resize", () => { if ((was <= 820) !== narrow()) build(); else paint(); was = innerWidth; });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", build);
new MutationObserver(build).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
const read = () => { const k = location.hash.slice(1); if (SCREENS.some((s) => s[0] === k) && k !== ui.screen) go(k); };
window.addEventListener("hashchange", read);
{ const k = location.hash.slice(1); if (SCREENS.some((s) => s[0] === k)) ui.screen = k; }
build();
(window as unknown as { skinstudioProto: object }).skinstudioProto = { ui, sign, shot: (s: string) => (SCREENS.some((x) => x[0] === s) ? (go(s), true) : SCREENS.map((x) => x[0])) };
