import { clinic } from "../../content/clinic";
import { map } from "../map";
import { products } from "../../content/products";
import { sample } from "../../content/sample";
import { icon } from "../draw";
import { go, html, inr, type Page, tag } from "../html";
import { pic } from "../media";
import { ask, doctorCards, head, hours, last, MADE, more, openDays } from "../parts";

export const doctorsPage: Page = {
  id: "doctors", title: "Doctors", about: "The doctors at The Skin Studio in Pune: degree, registration number, days and languages, and how to check them yourself.",
  body: () => html`<section class="wrap top"><h1>Doctors</h1><p class="lead">A degree on a wall is easy to print. Each doctor here has a registration number that you can check yourself.</p>${doctorCards()}
<div class="check"><h2>Check a registration in two minutes</h2><ol><li>Copy the name and the number from this page.</li><li>For a dermatologist, search the <a href="https://www.nmc.org.in/information-desk/indian-medical-register/" rel="noopener">Indian Medical Register</a>. For a homeopathic doctor, ask the <a href="https://www.nch.org.in/" rel="noopener">homeopathy commission</a> or the state council.</li><li>The name, the degree and the number must match. If they do not, ask us, and do not come before you have an answer.</li></ol><p class="note">The people on this page are made up, so their numbers will not be found.</p></div></section>${last()}`,
};
const CARE = "What you promise when something goes wrong: who calls back and when, and how you answer a complaint";
const WASTE = "How you clean and sterilise, who services the machines and when, and which emergency kit stands ready";
export const safety: Page = {
  id: "safety", title: "Safety and trust", about: "How The Skin Studio works: who may treat, what you sign, what happens if something goes wrong, and why there are no before-and-after photos.",
  body: () => html`<section class="wrap top"><h1>Check us before you trust us</h1><p class="lead">This is how we work. Hold us to it.</p>
<div class="rules">
<article class="tone-aqua">${icon("person")}<h2>A doctor decides</h2><p>Only a dermatologist can be booked for a laser, HIFU, Hydrafacial or PRP. Trained staff may help, and the doctor finishes the visit in their own name.</p></article>
<article class="tone-sand">${icon("paper")}<h2>No signature, no treatment</h2><p>Our system does not let a treatment start before you signed the consent for it. Under 18, a parent or guardian signs.</p></article>
<article class="tone-coral">${icon("stop")}<h2>You can stop</h2><p>Before, during, or halfway through a plan. You can take back a consent at any time, and we write down that you did.</p></article>
<article class="tone-violet">${icon("lock")}<h2>Few people see your record</h2><p>Reception sees your name, your visits and your bills, not your medical notes. Every person who opens your file is written down.</p></article>
</div></section>
<section class="honest"><div class="wrap">${head("Why there are no before-and-after photos", "Since October 2026 the medical council's rules do not allow doctors to use them in promotion, and the same goes for patient reviews. We think that is right. Light, angle and make-up change a photo more than most treatments do, and one happy face says nothing about your skin.")}<div class="instead"><p>${icon("check")}<span><b>What you get here</b> Films of how a treatment works, results of studies with their source, and the risks.</span></p><p>${icon("check")}<span><b>What you get in the clinic</b> Photos of your own skin, only if you agree, kept in your record, so you and your doctor can compare.</span></p></div></div></section>
<section class="wrap two"><div><h2>If something goes wrong</h2><p>Call ${clinic.phone}. ${sample("A doctor calls you back on the same day and sees you if needed.", CARE)} For trouble with breathing, swelling of the face or a strong reaction, call 112 at once.</p><p>${sample("We keep a kit for allergic reactions in every treatment room, and two people know how to use it.", WASTE)}</p></div><div><h2>If you are not happy</h2><p>Tell ${clinic.complaints}. ${sample("You get an answer in writing within 7 days.", CARE)} You can also complain to the medical council of the state.</p><p>Clinic registration: ${clinic.licence}</p></div></section>
<section class="wrap two"><div><h2>Clean rooms</h2><p>${sample("New tips, blades and needles for each person. Surfaces are wiped between visits, and medical waste goes to a licensed collector.", WASTE)}</p></div><div><h2>Machines</h2><p>${sample("Each machine is serviced once a year. Ask to see the last report.", WASTE)}</p>${more("prices", "See what each treatment costs")}</div></section>${last()}`,
};
export const productsPage: Page = {
  id: "products", title: "Products", about: "The skin care products sold at The Skin Studio in Pune, what is inside, how to use them, and who should not.",
  body: () => html`<section class="wrap top"><h1>Products</h1><p class="lead">Four products, sold at the desk. Your doctor tells you which of them you need, and often that is only the sunscreen.</p>
<ul class="goods">${products.map((p) => html`<li id="${p.slug}">${pic(p.picture, `${p.name}, a plain sample pack`, "(min-width:1100px) 380px, (min-width:700px) 46vw, 92vw")}<div><h2>${p.name}</h2><p class="size">${p.about}</p><p>${p.say}</p><p><b>How.</b> ${p.how}</p><p><b>Careful.</b> ${p.not}</p><p class="price">${inr(p.price)}${tag(p.price)}</p></div></li>`)}</ul></section>
<section class="day"><div class="wrap">${head("In which order", "Thin before thick, and sunscreen always last.")}<div class="seg" role="group" aria-label="Time of day"><button type="button" data-time="morning" aria-pressed="true">Morning</button><button type="button" data-time="night" aria-pressed="false">Night</button></div>
${(["morning", "night"] as const).map((w) => html`<ol class="order" data-when="${w}" ${w === "night" ? html`hidden` : ""}>${products.filter((p) => p.when.includes(w)).sort((a, b) => a.order - b.order).map((p) => html`<li>${pic(p.picture, "", "160px")}<b>${p.name}</b></li>`)}</ol>`)}</div></section>
<section class="wrap"><p class="note">${MADE}s of plain sample packs. We sell medicines only to our own patients with a prescription, so you will not find them here. Nothing is sold on this website.</p></section>${last()}`,
};
export const visit: Page = {
  id: "visit", title: "Find us", about: "Address, opening hours and rooms of The Skin Studio in Pune.",
  body: () => html`<section class="wrap top"><h1>Find us</h1><div class="find"><div><dl class="facts tall"><div><dt>Address</dt><dd>${clinic.address}</dd></div><div><dt>Open</dt><dd>${openDays}, ${hours}${tag(clinic.open)}<br>Closed on ${clinic.closed.join(" and ")}</dd></div><div><dt>Phone and WhatsApp</dt><dd>${clinic.phone}</dd></div><div><dt>E-mail</dt><dd>${clinic.email}</dd></div></dl><p data-open class="open"></p><div class="row">${ask()}<a class="btn ghost" href="${go("my")}">I have a visit</a></div></div>${pic("room-reception", "The reception desk with two chairs beside it", "(min-width:900px) 640px, 92vw", { first: true })}</div></section>
<section class="wrap two way"><div><h2>From the bus stop</h2><ul class="ticks"><li>${icon("check")}Get off at Demo Park and cross Sample Lane.</li><li>${icon("check")}The door is under the coral sign, two minutes on foot.</li><li>${icon("check")}Cars and scooters park behind the house.</li></ul><p class="note">This street does not exist.${tag(clinic.address)}</p></div>${map()}</section>
<section class="wrap two"><div><h2>Before your first visit</h2><ul class="ticks"><li>${icon("check")}Bring your medicines and allergies on a list.</li><li>${icon("check")}Come without make-up on the skin you want to show.</li><li>${icon("check")}Plan 20 minutes. Nothing is done to your skin that day.</li></ul></div><div><h2>Bringing a child</h2><p>Under 18, a parent or guardian comes along and signs. The doctor talks to both of you.</p></div></section>`,
};
export const privacy: Page = {
  id: "privacy", title: "Privacy", about: "What this website knows about you, and what the clinic does with a request for a visit.",
  body: () => html`<section class="wrap top thin words"><h1>Privacy</h1><p class="lead">This website does not watch you.</p>
<h2>When you read</h2><p>There are no cookies, no counters and no advertising. The pages load nothing from other companies.</p>
<h2>When you ask for a visit</h2><p>We get your name, your number, the treatment, and the day you would like. Reception uses them to call you, and for nothing else. Please do not write about your health on the form. We ask about it in the clinic.</p><p>We keep a request that did not become a visit for ${sample("6 months", "How long you keep a website request, and who answers privacy questions (your lawyer should check the text)")}.</p>
<h2>When you open a private link</h2><p>A link shows one thing: a visit, a bill, a prescription or a consent text. It opens only with the code that we tell you ourselves, it closes after some days, and it locks after 5 wrong codes. We write down when it was opened. Do not pass it on.</p>
<h2>What you can ask for</h2><p>You can ask what we hold about you, have a mistake corrected, take back a consent, or ask us to remove what the law does not make us keep. Talk to ${clinic.complaints}.</p></section>`,
};
export const pictures: Page = {
  id: "pictures", title: "Pictures and films", about: "Where the pictures and films on this website come from.",
  body: () => html`<section class="wrap top thin words"><h1>Pictures and films</h1><p class="lead">None of them shows a patient, a doctor or a result.</p><p>The films, the rooms and the packs were modelled and rendered by a computer for this website, with the help of AI. They carry no other licence. The doctors are drawings. The letters are Gabarito, a free typeface under the SIL Open Font License.</p><p>Photos of the real rooms and packs can take their place, one by one.</p></section>`,
};
