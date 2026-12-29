import { clock, dmy, inr, weekday } from "../../core/kit";
import type { Opened } from "../../core/links";
import { html, type Html, raw } from "../html";

// A patient's private page. The key stands behind the # and never reaches a log. Nothing is stored on the device, and closing the page forgets it.
declare const DEMO: boolean;
const call = async (path: string, body: object): Promise<unknown> => {
  if (DEMO) return await (await import("../../demo/engine")).call(path, body as never);
  let r: Response;
  try { r = await fetch(path, { method: "POST", headers: { "x-skin": "1", "content-type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Error("No connection. Please try again."); }
  const v = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) throw new Error(v.error ?? "That did not work. Please call us.");
  return v;
};
const box = document.querySelector<HTMLElement>("[data-page]"), none = document.querySelector<HTMLElement>("[data-none]");
const put = (h: Html) => { if (box) { box.innerHTML = `<div class="sheet">${h.text}</div>`; if (none) none.hidden = true; } };
/** What went wrong stands beside the field it is about, or above the buttons. */
const say = (e: unknown) => {
  const b = [...(box?.querySelectorAll<HTMLElement>(".bad") ?? [])].find((x) => !x.parentElement?.closest("[hidden]")), f = b?.id ? box?.querySelector<HTMLElement>(`[aria-describedby~="${b.id}"]`) : null;
  if (b) { b.textContent = e instanceof Error ? e.message : "That did not work. Please call us."; b.hidden = false; }
  if (f) { f.setAttribute("aria-invalid", "true"); f.focus(); }
};
/** People who listen start where the news is. */
const hear = (what: string) => box?.querySelector<HTMLElement>(what)?.focus({ preventScroll: true });
const bad = (id: string) => raw(`<p class="bad" id="${id}" role="alert" hidden></p>`), BAD = raw('<p class="bad" role="alert" hidden></p>'), sample = DEMO ? raw('<p class="note">Sample. This person is made up.</p>') : "";
const foot = (d: Opened) => html`<p class="note">${[d.clinic, d.address].filter(Boolean).join(", ")}${d.phone ? html`, <a href="tel:${d.phone.replace(/[^+\d]/g, "")}">${d.phone}</a>` : ""}. This page opens until ${dmy(d.ends)}. Close it when you are done, and do not pass the link on.</p>${sample}`;
const row = (a: string, b: string | Html) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`;
const button = (step: string, words: string, quiet = false) => html`<button class="btn${quiet ? " ghost" : ""}" data-step="${step}">${words}</button>`;

function view(d: Opened): Html {
  if (d.kind === "visit") return html`<h1>${d.past ? "Your visit" : `See you soon, ${d.first}`}</h1><p class="state${d.past ? " no" : ""}">${d.status === "confirmed" ? "Confirmed" : d.state}</p>
    <dl class="facts">${row("When", `${weekday(d.date)}, ${dmy(d.date)}, ${clock(d.start)}`)}${row("What", `${d.what}, about ${d.mins} minutes`)}${row("With", d.doctor)}${row("Where", `${d.room}, ${d.address}`)}</dl>
    ${d.treatment && !d.past ? html`<p>Come without make-up or cream on the area. Tell us about new medicines, a tan or an infection before we start.</p>` : ""}${d.asked && !d.past ? html`<p class="state no">You asked for another time${d.wants === "Any other time" ? "" : `: ${d.wants}`}. We will call you</p>` : ""}
    ${d.past ? "" : html`<div data-part="first">${BAD}<div class="row">${d.status === "booked" || d.asked ? button("confirm", d.asked ? "I will come as booked" : "I will be there") : ""}<button class="btn ghost" data-show="other">Ask for another time</button>${d.begun ? "" : html`<button class="btn ghost" data-show="not">I can't come</button>`}</div></div>
    <form data-part="other" novalidate hidden><h2 tabindex="-1">Ask for another time</h2><div class="field"><label for="day">Which day suits you?</label><input id="day" type="date" min="${d.today}" max="${d.until}" aria-describedby="dayhint daybad">${bad("daybad")}<p class="note" id="dayhint">Leave it empty if any day is fine.</p></div><fieldset><legend>What time?</legend><div class="chips">${["Any time", "Morning", "Afternoon", "Evening"].map((p, i) => html`<label class="pick"><input type="radio" name="part" value="${i ? p : ""}" ${i ? "" : raw("checked")}><span>${p}</span></label>`)}</div></fieldset><p>Your visit stays booked until we call you.</p><div class="row"><button class="btn" type="submit">Send</button><button class="btn ghost" type="button" data-back>Back</button></div></form>
    <div data-part="not" hidden><h2 tabindex="-1">Cancel this visit?</h2><p>We will call you and offer a new time.</p>${BAD}<div class="row">${button("cancel", "Yes, cancel it")}<button class="btn ghost" data-back>No, keep it</button></div></div>`}`;
  if (d.kind === "bill") return html`<h1>Bill ${d.id}</h1><p>${d.first}, ${dmy(d.date)}</p>${d.cancelled ? html`<p class="state no">This bill was cancelled. You owe nothing on it</p>` : d.due > 0 ? html`<p class="state no">${inr(d.due)} still open</p>` : html`<p class="state">Paid in full</p>`}
    <table><thead><tr><th scope="col">For</th><th scope="col">Amount</th></tr></thead><tbody>${d.lines.map((l) => html`<tr><th scope="row">${l.label}${l.qty > 1 ? ` × ${l.qty}` : ""}${l.discount ? html`<br><small>Less ${inr(l.discount)}</small>` : ""}</th><td>${inr(l.qty * l.paise - l.discount)}</td></tr>`)}${d.credit ? html`<tr><th scope="row">Credit</th><td>${inr(-d.credit)}</td></tr>` : ""}<tr class="sum"><th scope="row">Total</th><td>${inr(d.total)}</td></tr>${d.pays.map((p) => html`<tr><th scope="row">${p.paise < 0 ? "Returned" : "Paid"} on ${dmy(p.date)}, ${p.mode}</th><td>${inr(p.paise)}</td></tr>`)}</tbody></table>
    ${d.due > 0 ? html`<p>You can pay at the desk by UPI, card or cash. This page never asks for your card.</p>` : ""}`;
  if (d.kind === "rx") return html`<h1>Your prescription</h1>${d.replaced ? html`<p class="state no">There is a newer version. Please ask us for it</p>` : ""}<p>For ${d.full}, ${dmy(d.date)}</p><ul class="rxl">${d.lines.map((l) => html`<li><b>${[l.name, l.name.includes(l.potency) ? "" : l.potency].filter(Boolean).join(" ")}</b><br>${[l.dose, l.often, l.days].filter(Boolean).join(", ")}</li>`)}</ul>${d.advice ? html`<h2>Advice</h2><p>${d.advice}</p>` : ""}${d.follow ? html`<h2>Next visit</h2><p>${dmy(d.follow)}</p>` : ""}<p>${d.doctor}, ${d.qual}<br>Registration ${d.reg}</p><p>Do not stop other medicines without asking the doctor who gave them.</p>`;
  return html`<h1>Before your ${d.what}</h1>${d.signed ? html`<p class="state">You signed this consent already</p>` : html`<p>Take your time. You sign in the clinic, after the doctor has talked with you${d.guardian ? `. ${d.guardian} signs as guardian` : ""}. You can also say no.</p>`}<div class="body">${d.body}</div><p class="note">Text version ${d.version}</p>${BAD}${d.asked ? html`<p class="state no">We have your question and will answer you before your visit</p>` : html`<div class="row">${button("question", "I have a question")}</div>`}`;
}
function door(key: string): void {
  put(html`<h1>Your private page</h1><p id="codehint">Type the 6 digits that we told you at the desk or on the phone.</p><form class="open-it" novalidate><label class="pin"><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" aria-label="Code with 6 digits" aria-describedby="codehint codebad"></label>${bad("codebad")}<button class="btn" type="submit">Open</button></form>${DEMO && key.startsWith("demo-") ? html`<p class="note">Demo code: 246 810</p>` : ""}`);
  const f = box?.querySelector("form"), i = box?.querySelector<HTMLInputElement>("#code");
  i?.focus();
  // The engine of the demo is large. It loads while the person types.
  if (DEMO) void import("../../demo/engine");
  if (i) i.oninput = () => { const d = i.value.replace(/\D/g, "").slice(0, 6); i.value = d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d; };
  if (f && i) f.onsubmit = async (e) => {
    e.preventDefault();
    // A code that is too short is not sent, because five wrong ones lock the page.
    if (i.value.replace(/\D/g, "").length < 6) { say(new Error("Type all 6 digits.")); return; }
    const go = f.querySelector("button"); if (go) { go.disabled = true; go.textContent = "One moment…"; }
    try { show(key, i.value, await call("/api/web/open", { key, code: i.value }) as Opened); } catch (x) { say(x); if (go) { go.disabled = false; go.textContent = "Open"; } i.value = ""; i.focus(); }
  };
}
function show(key: string, code: string, d: Opened, words = ""): void {
  put(html`${words ? html`<p class="state" data-news tabindex="-1">${words}</p>` : ""}${view(d)}${foot(d)}`);
  box?.querySelector("h1")?.setAttribute("tabindex", "-1");
  scrollTo({ top: 0 }); hear(words ? "[data-news]" : "h1");
  const send = async (b: HTMLButtonElement | null | undefined, body: object) => {
    if (b) b.disabled = true;
    try { const r = await call("/api/web/do", { key, code, ...body }) as { say: string }; show(key, code, await call("/api/web/open", { key, code }) as Opened, r.say); } catch (x) { say(x); if (b) b.disabled = false; }
  };
  for (const b of box?.querySelectorAll<HTMLButtonElement>("[data-step]") ?? []) b.onclick = () => send(b, { step: b.dataset["step"] });
  // The other time and the question before cancelling open in place of the first buttons.
  let from = "";
  const turn = (to: string) => { for (const p of box?.querySelectorAll<HTMLElement>("[data-part]") ?? []) p.hidden = p.dataset["part"] !== to; for (const b of box?.querySelectorAll<HTMLElement>(".bad") ?? []) b.hidden = true; hear(to === "first" ? `[data-show="${from}"]` : `[data-part="${to}"] h2`); from = to; };
  for (const b of box?.querySelectorAll<HTMLButtonElement>("[data-show]") ?? []) b.onclick = () => turn(b.dataset["show"] ?? "");
  for (const b of box?.querySelectorAll<HTMLButtonElement>("[data-back]") ?? []) b.onclick = () => turn("first");
  const f = box?.querySelector("form");
  if (f) f.onsubmit = (e) => { e.preventDefault(); box?.querySelector("#day")?.removeAttribute("aria-invalid"); for (const b of f.querySelectorAll<HTMLElement>(".bad")) b.hidden = true; const v = new FormData(f); void send(f.querySelector<HTMLButtonElement>("[type=submit]"), { step: "move", day: box?.querySelector<HTMLInputElement>("#day")?.value ?? "", part: String(v.get("part") ?? "") }); };
}
const go = () => { const key = location.hash.slice(1); if (key.length > 8 && key !== "main") door(key); else if (box && none) { box.innerHTML = ""; none.hidden = false; } };
addEventListener("hashchange", go); go();
