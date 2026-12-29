import { clinic } from "../../content/clinic";
import { addDays, digits, dmy, nowAt, weekday } from "../../core/kit";
import { leaveAsk, ONE, overlay } from "./one";

// The form that asks for a visit. In the clinic it goes to the server. In the demo it waits in this browser until the app opens.
declare const DEMO: boolean;
declare const APP: string;
function form(at: string): void {
  const f = document.querySelector<HTMLFormElement>("#ask"), days = document.querySelector<HTMLElement>("[data-days]"), bad = document.querySelector<HTMLElement>(".bad"), sent = document.querySelector<HTMLElement>(".sent");
  if (!f || !days || !bad || !sent) return;
  const what = f.elements.namedItem("service") as HTMLSelectElement, slug = [...what.options].findIndex((o) => o.dataset["slug"] === at);
  if (slug >= 0) what.selectedIndex = slug;
  let day = "";
  const now = nowAt(Date.now()), list: string[] = [];
  for (let k = 1; list.length < 12; k++) { const d = addDays(now.date, k); if (!clinic.closed.includes(weekday(d))) list.push(d); }
  const chip = (d: string) => { const b = document.createElement("button"), t = document.createElement("b"); b.type = "button"; b.setAttribute("aria-pressed", String(d === day)); if (d) { t.textContent = String(Number(d.slice(8))); b.append(weekday(d).slice(0, 3), t); b.setAttribute("aria-label", `${weekday(d)} ${dmy(d)}`); } else b.append("Any", document.createElement("br"), "day"); b.onclick = () => { day = d; for (const x of days.children) x.setAttribute("aria-pressed", String(x === b)); }; return b; };
  days.replaceChildren(chip(""), ...list.map(chip));
  const name = f.elements.namedItem("name") as HTMLInputElement, mobile = f.elements.namedItem("mobile") as HTMLInputElement;
  const refuse = (say: string, e?: HTMLInputElement) => { bad.textContent = say; bad.hidden = false; for (const x of [name, mobile]) x.setAttribute("aria-invalid", String(x === e)); e?.focus(); };
  f.onsubmit = async (e) => {
    e.preventDefault(); bad.hidden = true;
    if (name.value.trim().length < 2) return refuse("Please write your name.", name);
    if (digits(mobile.value).slice(-10).length !== 10) return refuse("Please write a mobile number with 10 digits.", mobile);
    const d = new FormData(f), ask = { service: Number(what.value), date: day, part: String(d.get("part") ?? ""), name: name.value.trim(), mobile: mobile.value, website: String(d.get("website") ?? "") }, go = f.querySelector<HTMLButtonElement>("[type=submit]");
    if (go) go.disabled = true;
    try {
      if (DEMO) leaveAsk(ask);
      else { const r = await fetch("/api/web/request", { method: "POST", headers: { "x-skin": "1", "content-type": "application/json" }, body: JSON.stringify(ask) }), v = await r.json().catch(() => ({})) as { error?: string }; if (!r.ok) return refuse(v.error ?? "That did not work. Please call us."); }
    } catch { return refuse("No connection. Please try again, or call us."); } finally { if (go) go.disabled = false; }
    const [h, p, row] = [sent.querySelector("h2"), sent.querySelector("p"), sent.querySelector(".row")];
    if (h) h.textContent = `Thank you, ${ask.name.split(" ")[0]}`;
    if (p) p.textContent = `Your request is with reception. We call you on ${digits(mobile.value).slice(-10).replace(/(\d{5})/, "$1\u00a0")}${day ? ` about ${weekday(day)} ${dmy(day)}` : ""}. Nothing is booked yet.`;
    if (row && DEMO) { const a = document.createElement("a"); a.className = "btn"; a.textContent = "See it arrive at reception"; a.href = `${APP}#as-reception~enquiry-latest`; if (ONE) a.onclick = (x) => { x.preventDefault(); overlay.door("app", "as-reception~enquiry-latest"); }; row.replaceChildren(a); const n = document.createElement("p"); n.className = "note"; n.textContent = "This is a prototype, so nobody calls you. The request stays in your browser."; row.after(n); }
    f.hidden = true; sent.hidden = false; sent.focus();
  };
}
if (ONE) addEventListener("page", (e) => { const d = (e as CustomEvent<{ id: string; at: string }>).detail; if (d.id === "book") form(d.at); }); else form(location.hash.slice(1));
