import { clinic } from "../content/clinic";
import { samples } from "../content/sample";
import { go, html, type Html, type Page, raw } from "./html";
import { hours, openDays } from "./parts";
import { book, my, team } from "./pages/doors";
import { home } from "./pages/home";
import { list, prices, treatmentPages } from "./pages/treatments";
import { doctorsPage, pictures, privacy, productsPage, safety, visit } from "./pages/trust";

// The frame around every page, and the list of pages. A new page needs one line here.

export const needed: Page = {
  id: "needed", title: "What we need from the clinic", about: "Everything on this website that is still a sample.",
  body: () => html`<section class="wrap top thin words"><h1>What we need from the clinic</h1><p class="lead">These details are still made up. Each one is marked as a sample where it stands.</p><ol class="ticks" style="margin-top:28px;list-style:decimal;padding-left:1.3em">${samples().map((s) => html`<li style="display:list-item">${s.need}</li>`)}<li style="display:list-item">A doctor of the clinic reads every medical text, and a lawyer reads the page against the advertising rules of October 2026</li></ol></section>`,
};
export const pages: Page[] = [home, list, ...treatmentPages, productsPage, doctorsPage, prices, safety, visit, book, my, team, privacy, pictures, needed];
const NAV = [["treatments", "Treatments"], ["products", "Products"], ["doctors", "Doctors"], ["prices", "Prices"], ["safety", "Safety"], ["visit", "Find us"]] as const;
const strip = html`<aside class="proto"><div class="wrap"><p><b>Prototype.</b> <span class="smp">sample</span> means made up</p><div class="looks"><button type="button" aria-expanded="false">View as</button><div hidden><p>Screen</p><div class="seg" role="group" aria-label="Screen"><button type="button" data-view="phone">Phone</button><button type="button" data-view="desktop">Desktop</button></div><p>Colours</p><div class="seg" role="group" aria-label="Colours"><button type="button" data-look="light">Light</button><button type="button" data-look="dark">Dark</button></div><button class="four" type="button" data-view="all">All four side by side</button></div></div></div></aside>`;
const footer = (proto: boolean): Html => html`<footer><div class="wrap"><div><div><p class="brand">${clinic.name}</p><p>${clinic.address}</p><p>${openDays}, ${hours}</p><p>${clinic.phone}</p></div>
<nav aria-label="Clinic"><h2>Clinic</h2><ul>${NAV.map(([id, t]) => html`<li><a href="${go(id)}">${t}</a></li>`)}</ul></nav><nav aria-label="Patients"><h2>Patients</h2><ul><li><a href="${go("book")}">Ask for a visit</a></li><li><a href="${go("my")}">My visit, bill or prescription</a></li><li><a href="${go("privacy")}">Privacy</a></li></ul></nav><nav aria-label="Team"><h2>Team</h2><ul><li><a href="${go("team")}">Sign in</a></li><li><a href="${go("pictures")}">Pictures and films</a></li>${proto ? html`<li><a href="${go("needed")}">What is still a sample</a></li>` : ""}</ul></nav></div>
<p class="note">General information, not medical advice. A doctor decides with you.${proto ? " This is a prototype. People, prices, products and numbers on it are samples." : ""}</p></div></footer>`;
/** The part of a page between <body> and </body>, without the scripts. */
export const around = (main: Html | "", proto: boolean, here = ""): Html => html`<a class="btn skip" href="#main">Skip to the text</a>${proto ? strip : ""}<header class="bar"><div class="wrap"><a class="brand" href="${go("home")}">${clinic.name}</a><button class="burger" type="button" aria-expanded="false" aria-controls="nav">Menu</button><nav id="nav" aria-label="Main">${NAV.map(([id, t]) => html`<a href="${go(id)}" ${raw(id === here ? 'aria-current="page"' : "")}>${t}</a>`)}</nav><a class="btn" href="${go("book")}">Ask for a visit</a></div></header><main id="main">${main}</main>${["book", "my", "team"].includes(here) ? "" : html`<a class="btn quick" href="${go("book")}">Ask for a visit</a>`}${footer(proto)}`;
