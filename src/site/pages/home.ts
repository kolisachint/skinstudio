import { clinic, rooms } from "../../content/clinic";
import { byId, helps, treatments } from "../../content/treatments";
import { crowd, icon } from "../draw";
import { go, html, type Page } from "../html";
import { film, pic } from "../media";
import { ask, card, doctorCards, head, hours, last, MADE, more, openDays } from "../parts";

const hifu = byId(6);
const STEPS = [
  { t: "A doctor looks first", p: "Nobody treats you on the first visit. You sit at a table, tell your story, and hear what fits, what does not, and what it costs.", img: "room-consult", alt: "A table with two chairs in the consult room", tone: "blush" },
  { t: "You read before you sign", p: "The consent text comes to your phone, with the risks in plain words. Read it at home and ask what is not clear. You sign here, with the doctor.", img: "", alt: "", tone: "sand" },
  { t: "A named doctor is in charge", p: "Your visit shows who treats you. Lasers, HIFU, Hydrafacial and PRP can be booked only with a dermatologist, and that doctor closes the visit in their own name.", img: "room-laser-room", alt: "The laser room with a treatment bed and a laser machine", tone: "violet" },
  { t: "We ask how you are", p: "Reception calls you 7 and 30 days after a treatment. If something worries you sooner, call us and a doctor looks at it.", img: "room-reception", alt: "The reception desk with two chairs beside it", tone: "coral" },
];
export const home: Page = {
  id: "home", title: "The Skin Studio, skin clinic in Pune", about: "Laser, skin care and homeopathy in Pune. See how each treatment works, what it costs, what studies found, and who should not have it.", class: "home",
  body: () => html`
<section class="hero">${film("hero", "Light moves over skin of three shades", "100vw", { first: true })}<div class="wrap"><h1>See what happens in your skin before you decide</h1><p>Laser, skin care and homeopathy in Pune. For each treatment we show how it works, what it costs, and who should not have it.</p><div class="row">${ask()}<a class="btn clear" href="${go("treatments")}">See the treatments</a></div></div></section>
<div class="wrap now"><p>${icon("clock")}<span data-open>${openDays}, ${hours}</span></p><p>${icon("pin")}<span>${clinic.address}</span></p><p>${icon("phone")}<span>${clinic.phone}</span></p></div>
<section class="wrap" id="help">${head("What brings you here?", "Choose one, or look at all of them. A doctor checks first whether it suits you.")}
<div class="chips" role="group" aria-label="What brings you here">${["Show all", ...helps].map((h, i) => html`<button type="button" data-help="${i ? h : ""}" aria-pressed="${i ? "false" : "true"}">${h}</button>`)}</div>
<div class="cards" data-cards>${treatments.filter((t) => t.id !== 1).concat(byId(1)).map((t) => card(t))}</div><p class="note">${MADE}s and films. They show how a treatment works, not a patient.</p></section>
<section class="path"><div class="wrap">${head("Your way through the clinic")}<ol>${STEPS.map((s, i) => html`<li class="tone-${s.tone}" style="--i:${i}"><div><h3>${s.t}</h3><p>${s.p}</p></div>${s.img ? pic(s.img, s.alt, "(min-width:900px) 620px, 92vw") : html`<div class="phone" aria-hidden="true"><div><b>Consent text</b><strong>ND YAG laser</strong><p>The laser breaks up pigment in the skin. Several sessions can be needed and the result differs between people. Redness, swelling and small scabs can follow.</p><i></i><i></i><i></i><span>I have a question</span></div></div>`}</li>`)}</ol></div></section>
<section class="honest"><div class="wrap">${head("Ask who counted", "HIFU tightens the skin. How often it works depends on who you ask. In a review of studies, doctors saw a change in most people after three months. The patients saw it in fewer than half.")}
<div class="crowds">${hifu.results.crowds?.map(crowd)}</div><p class="note">Pooled results of 337 people rated by doctors and 81 who rated themselves. They are not results of this clinic. <a href="${hifu.sources[0]?.url}" rel="noopener">Read the review</a>. You will find such numbers with every treatment that has them, in place of before-and-after photos. ${more("safety", "Why we show no such photos")}</p></div></section>
<section class="wrap">${head("Who will treat you", "", more("doctors", "Check their registration"))}${doctorCards()}</section>
<section class="tour"><div class="wrap">${head("Look around", "Four rooms on one floor, and a door that closes.")}<div class="strip" tabindex="0" role="group" aria-label="Pictures of the clinic"><figure>${pic("clinic", "The clinic seen from above with its roof off: reception, consult room, laser room and skin care room", "(min-width:900px) 760px, 88vw")}<figcaption><b>From above</b> Reception, consult room, laser room and skin care room.</figcaption></figure>${rooms.filter((r) => r.picture).map((r) => html`<figure>${pic(r.picture, r.name, "(min-width:900px) 640px, 80vw")}<figcaption><b>${r.name}</b> ${r.about}</figcaption></figure>`)}</div><p class="note">Computer-made pictures of a sample clinic. Photos of the real rooms go here.</p></div></section>
<section class="wrap"><div class="shelf"><div>${head("Four things for home", "We sell only what a treatment needs beside it. Ask at the desk, or look at what is inside first.")}${more("products", "See the products")}</div>${pic("products", "Sunscreen, moisturiser, serum and face wash in plain sample packs", "(min-width:900px) 700px, 92vw")}</div></section>
${last()}`,
};
