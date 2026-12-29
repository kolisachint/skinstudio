// Films load when somebody reaches them, and only the ones on screen run.
const calm = matchMedia("(prefers-reduced-motion:reduce)"), net = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection, slim = net?.saveData || /2g|3g/.test(net?.effectiveType ?? "");
let see: IntersectionObserver | null = null;
export function films(at: ParentNode): void {
  see?.disconnect();
  see = new IntersectionObserver((list) => { for (const e of list) { const b = e.target as HTMLElement; if (e.isIntersecting && !b.dataset["held"] && !calm.matches && !slim) run(b); else rest(b); } }, { threshold: 0.35 });
  for (const b of at.querySelectorAll<HTMLElement>(".film")) {
    const v = b.querySelector("video"), hold = b.querySelector<HTMLButtonElement>(".hold");
    if (!v || !hold) continue;
    const off = calm.matches || slim;
    hold.hidden = false; hold.classList.toggle("off", Boolean(off)); hold.setAttribute("aria-label", off ? "Play the film" : "Pause the film"); if (off) b.dataset["held"] = "1";
    hold.onclick = () => { const stop = !b.dataset["held"]; if (stop) { b.dataset["held"] = "1"; rest(b); } else { delete b.dataset["held"]; run(b); } hold.classList.toggle("off", stop); hold.setAttribute("aria-label", stop ? "Play the film" : "Pause the film"); };
    if (b.dataset["steps"] !== undefined) steps(v);
    // The first picture of the page comes first. Its film waits until the page has loaded.
    if (document.readyState === "complete") see.observe(b); else addEventListener("load", () => setTimeout(() => see?.observe(b), 300), { once: true });
  }
}
function run(b: HTMLElement): void { const v = b.querySelector("video"); if (!v) return; if (!v.src) { v.src = (matchMedia("(max-width:600px)").matches && v.dataset["tall"]) || (v.dataset["src"] ?? ""); v.addEventListener("playing", () => b.classList.add("on"), { once: true }); } void v.play().catch(() => {}); }
function rest(b: HTMLElement): void { b.querySelector("video")?.pause(); }
/** The three steps under a film light up one after the other. */
function steps(v: HTMLVideoElement): void {
  const li = [...document.querySelectorAll<HTMLElement>(".steps li")];
  const tick = () => { if (!v.isConnected) return; const p = v.duration ? (v.currentTime / v.duration) * li.length : 0; li.forEach((l, i) => { l.classList.toggle("here", Math.floor(p) === i); l.classList.toggle("past", Math.floor(p) > i); if (Math.floor(p) === i) l.style.setProperty("--at", `${(p - i) * 100}%`); }); if (!v.paused) requestAnimationFrame(tick); };
  v.addEventListener("play", tick);
}
