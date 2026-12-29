import { byId, CHECKED, sourceOf, type Treatment, treatments } from "../../content/treatments";
import { doctors } from "../../content/clinic";
import { plain } from "../../content/sample";
import { dmy } from "../../core/kit";
import { crowd, icon } from "../draw";
import { go, html, inr, type Page, tag } from "../html";
import { ask, card, head, last, MADE, more, shot } from "../parts";

export const list: Page = {
  id: "treatments", title: "Treatments", about: "All treatments at The Skin Studio in Pune, with time, price, how each one works and who should not have it.",
  body: () => html`<section class="wrap top"><h1>Treatments</h1><p class="lead">Start with a consultation if you are not sure. It is a talk, and nothing is done to your skin.</p>
<div class="cards">${[byId(1), ...treatments.filter((t) => t.id !== 1)].map((t) => card(t))}</div><p class="note">${MADE}s and films. They show how a treatment works, not a patient.</p></section>${last()}`,
};
const who = (t: Treatment) => doctors.map(plain).filter((d) => d.does.includes(t.id));
export const treatmentPages: Page[] = treatments.map((t) => ({
  id: t.slug, title: t.name, about: `${t.line} ${t.mins} minutes, ${inr(t.price)} in this sample. What to expect, what studies found, and who should wait.`, class: "treat",
  body: () => html`
<section class="first tone-${t.tone}"><div class="wrap"><div class="intro"><a class="up" href="${go("treatments")}">${icon("back")}All treatments</a><h1>${t.name}</h1><p class="lead">${t.line}</p><dl class="facts"><div><dt>Time</dt><dd>${t.mins} min</dd></div><div><dt>Price</dt><dd>${inr(t.price)}${tag(t.price)}</dd></div><div><dt>Doctor</dt><dd>${who(t).map((d) => d.short).join(", ")}${tag(doctors[0])}</dd></div></dl>${ask(t)}</div>
<figure class="see"><div class="shot" style="view-transition-name:shot-${t.slug}">${shot(t, "(min-width:900px) 760px, 100vw", { first: true, steps: Boolean(t.film) })}</div></figure></div>
<div class="wrap"><ol class="steps">${t.steps.map((s) => html`<li><h2>${s.title}</h2><p>${s.say}</p></li>`)}</ol></div></section>
<section class="wrap two"><div><h2>What you feel</h2><p>${t.feel}</p></div><div><h2>${t.treatment ? "Afterwards" : "Good to know"}</h2><ul class="ticks">${t.after.map((a) => html`<li>${icon("check")}${a}</li>`)}</ul></div></section>
<section class="plan"><div class="wrap">${head(t.treatment ? "How long it takes" : "How it goes")}<ol>${t.plan.map((p) => html`<li><h3>${p.when}</h3><p>${p.say}</p></li>`)}</ol></div></section>
<section class="honest"><div class="wrap">${head(t.results.head, t.results.say)}${t.results.crowds ? html`<div class="crowds${t.results.crowds.length === 1 ? " one" : ""}">${t.results.crowds.map((c) => { sourceOf(t, c.from); return crowd(c); })}</div>` : ""}${t.sources.length ? html`<p class="note">This comes from studies and guides, not from this clinic: ${t.sources.map((s, i) => html`${i ? ", " : ""}<a href="${s.url}" rel="noopener">${s.name}</a>`)}. Last checked ${dmy(CHECKED)}. Your doctor tells you what is realistic for your skin.</p>` : ""}</div></section>
${t.common || t.wait.length ? html`<section class="wrap risks">${t.common ? html`<div><h2>What can happen</h2><p><b>Common.</b> ${t.common}</p><p><b>Rare.</b> ${t.rare}</p><p>${more("safety", "What we do if something goes wrong")}</p></div>` : t.rare ? html`<div><h2>What can happen</h2><p>${t.rare}</p></div>` : ""}<div class="wait"><h2>${t.treatment ? "Wait, or talk to us first, if" : "See another doctor first if"}</h2><ul>${t.wait.map((w) => html`<li>${icon("hand")}${w}</li>`)}</ul></div></section>` : ""}
${last(t)}`,
}));
export const prices: Page = {
  id: "prices", title: "Prices", about: "Every price at The Skin Studio in one list, with the time each visit takes.",
  body: () => html`<section class="wrap top thin"><h1>Prices</h1><p class="lead">One session each. You hear the full price of your plan before you agree to anything, and every bill lists what you paid for.</p>
<ul class="prices">${treatments.slice().sort((a, b) => plain(a.price) - plain(b.price)).map((t) => html`<li class="tone-${t.tone}"><a href="${go(t.slug)}"><span><b>${t.name}</b><span>${t.mins} minutes</span></span><strong>${inr(t.price)}${tag(t.price)}</strong></a></li>`)}</ul>
<div class="ways"><p>${icon("check")}Pay by UPI, card, cash or bank transfer.</p><p>${icon("check")}Prices include GST where it applies.</p><p>${icon("check")}A question about a bill? Reception opens it with you, line by line.</p></div>
<p class="note">There are no offers and no rewards for bringing a friend. The medical council does not allow them, and they are a poor reason to treat your skin.</p></section>${last()}`,
};
