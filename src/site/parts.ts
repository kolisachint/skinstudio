import { clinic, doctors } from "../content/clinic";
import { plain, type Fact } from "../content/sample";
import type { Treatment } from "../content/treatments";
import { clock } from "../core/kit";
import { icon, portrait } from "./draw";
import { go, type Html, html, inr, tag } from "./html";
import { film, pic } from "./media";

// Pieces that several pages use.

export const MADE = "Computer-made picture";
export const hours = `${clock(plain(clinic.open)).replace(":00", "")} to ${clock(plain(clinic.close)).replace(":00", "")}`;
export const openDays = "Monday to Saturday";
export const ask = (t?: Treatment, words = "Ask for a visit"): Html => html`<a class="btn" href="${go("book", t?.slug)}">${words}</a>`;
export const shot = (t: Treatment, sizes: string, o: { first?: boolean; steps?: boolean } = {}): Html => t.film ? film(t.film, t.filmSays, sizes, o) : pic(t.still, t.slug === "homeopathy" ? "Small glass bottles with white pills" : "The consult room of the sample clinic", sizes, o);
/** A treatment as a card. The picture flies into the treatment's own page. */
export const card = (t: Treatment, sizes = "(min-width:1100px) 400px, (min-width:700px) 46vw, 84vw"): Html => html`<a class="card tone-${t.tone}" href="${go(t.slug)}" data-helps="${t.helps.join("|")}"><div class="shot" style="view-transition-name:shot-${t.slug}">${shot(t, sizes)}</div><div class="say"><h3>${t.name}</h3><p>${t.line}</p><p class="bits"><span>${icon("clock")}${t.mins} min</span><span>${icon("rupee")}${inr(t.price).slice(1)}${tag(t.price)}</span></p></div></a>`;
export const doctorCards = (): Html => html`<ul class="docs">${doctors.map((f) => { const d = plain(f), days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].filter((x) => !d.off.includes(x)); return html`<li class="doc tone-${d.tone}" id="${d.login === "owner" ? "ananya" : d.login === "doctor" ? "rohan" : "meera"}">${portrait(d)}<div><h3>${d.name}${tag(f)}</h3><p class="role">${d.job}</p><p>${d.about}</p><dl><div><dt>Degree</dt><dd>${d.qual}</dd></div><div><dt>Registration</dt><dd>${d.reg}</dd></div><div><dt>Days</dt><dd>${days.length === 6 ? "Monday to Saturday" : days.map((x) => x.slice(0, 3)).join(", ")}, from ${clock(d.start).replace(":00", "").replace(" ", "\u00a0")}</dd></div><div><dt>Speaks</dt><dd>${d.speaks}</dd></div></dl></div></li>`; })}</ul>`;
export const head = (h: string, p?: string | Html, link?: Html): Html => html`<div class="head"><h2>${h}</h2>${p ? html`<p>${p}</p>` : ""}${link ?? ""}</div>`;
export const more = (page: string, words: string): Html => html`<a class="more" href="${go(page)}">${words}${icon("next")}</a>`;
export const fact = (x: Fact<string>): Html => html`${x}`;
export const last = (t?: Treatment): Html => html`<section class="end"><div class="wrap"><h2>${t && t.treatment ? "Talk to a doctor first" : "Come and ask"}</h2><p>Leave your name and number. Reception calls you, answers your questions and finds a time. Nothing is booked until you say yes.</p><div class="row">${ask(t)}<a class="btn ghost" href="${go("visit")}">Where we are</a></div></div></section>`;
