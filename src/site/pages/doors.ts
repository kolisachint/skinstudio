import { clinic, doctors, staff } from "../../content/clinic";
import { plain } from "../../content/sample";
import { treatments } from "../../content/treatments";
import { DEMO_CODE, DEMO_LINKS } from "../../core/seed";
import { ROLE, type Role } from "../../core/words";
import { icon } from "../draw";
import { go, html, inr, type Page } from "../html";
import { hours, openDays } from "../parts";

// The pages that lead into the clinic's app: asking for a visit, a patient's private page, and the team's sign-in.

export const book: Page = {
  id: "book", title: "Ask for a visit", about: "Ask The Skin Studio in Pune for a visit. Reception calls you and finds a time.", script: "book",
  body: () => html`<section class="wrap top ask"><div><h1>Ask for a visit</h1><p class="lead">Reception calls you, answers your questions and finds a time. Nothing is booked until you say yes.</p><ul class="ticks"><li>${icon("check")}We call ${openDays}, ${hours}.</li><li>${icon("check")}We use your number for this call only.</li><li>${icon("check")}Please write nothing about your health here.</li></ul></div>
<form id="ask" novalidate><label for="what">What is it about?<select id="what" name="service">${treatments.map((t) => html`<option value="${t.id}" data-slug="${t.slug}">${t.id === 1 ? "I'm not sure yet" : `${t.name}, ${inr(t.price)}`}</option>`)}</select></label>
<fieldset><legend>Which day suits you?</legend><div class="chips days" data-days></div></fieldset>
<fieldset><legend>What time?</legend><div class="chips">${["Any time", "Morning", "Afternoon", "Evening"].map((p, i) => html`<label class="pick"><input type="radio" name="part" value="${i ? p : ""}" ${i ? "" : html`checked`}><span>${p}</span></label>`)}</div></fieldset>
<div class="pair"><label for="name">Your name<input id="name" name="name" autocomplete="name" maxlength="80" required></label><label for="mobile">Mobile number<input id="mobile" name="mobile" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="16" required></label></div>
<label class="trap" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
<p class="bad" role="alert" hidden></p><button class="btn" type="submit">Send the request</button><p class="note">By sending it you ask us to call you. ${html`<a href="${go("privacy")}">What we do with it</a>`}</p></form>
<div class="sent" hidden tabindex="-1"><div class="tick">${icon("check")}</div><h2></h2><p></p><div class="row"></div></div></section>`,
};
const DEMO = [["visit", "A visit", "Omkar has a laser visit this afternoon. He can confirm it, or ask for another time."], ["consent", "A consent text", "He reads the risks at home, before he signs."], ["bill", "A bill", "Pooja sees what she paid for, and what is still open."], ["rx", "A prescription", "Sunita sees what to take, and how often."]] as const;
export const my: Page = {
  id: "my", title: "Your private page", about: "Open the private link that The Skin Studio sent you.", script: "my",
  body: () => html`<section class="wrap top my" data-my><div data-none><h1>Your visit, bill or prescription</h1><p class="lead">We send you a private link for each. Open it from our message, and type the code that we tell you at the desk or on the phone.</p>
<div class="demo-only"><h2>Try it</h2><p>These links belong to made-up patients. The code for all of them is <b class="code">${DEMO_CODE.slice(0, 3)} ${DEMO_CODE.slice(3)}</b></p><ul class="tries">${DEMO.map(([k, t, p]) => html`<li><a href="${go("my", DEMO_LINKS[k])}" data-key="${DEMO_LINKS[k]}"><h3>${t}</h3><p>${p}</p>${icon("next")}</a></li>`)}</ul></div>
<h2>No link, or it does not open?</h2><p>Call us on ${clinic.phone}. For your safety we never put your details behind a link that somebody could guess.</p></div><div data-page></div></section>`,
};
const JOBS: [Role, string][] = [["reception", "Diary, arrivals, bills and website requests"], ["doctor", "Your visits, records, consent and prescriptions"], ["staff", "Today's treatments, session records and stock"], ["tenant", "Your own patients only"], ["owner", "Everything, with reports, prices and backup"]];
export const team: Page = {
  id: "team", title: "For our team", about: "Sign-in for doctors and staff of The Skin Studio.",
  body: () => html`<section class="wrap top"><h1>For our team</h1><p class="lead">Go straight to your own screen.</p><ul class="jobs">${JOBS.map(([r, p]) => html`<li><a href="${go("app", `as-${r}`)}" data-app="as-${r}"><h2>${ROLE[r]}</h2><p>${p}</p><span class="who demo-only">${[...doctors.map(plain), ...staff].find((d) => d.login === r)?.name ?? ""}</span>${icon("next")}</a></li>`)}</ul><p class="note demo-only">In this prototype each door opens without a password, and every patient behind it is made up. In the real clinic each person signs in with their own login.</p></section>`,
};
