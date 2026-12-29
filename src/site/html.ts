import { type Fact, isSample, plain } from "../content/sample";

// Pages are functions that return text. Everything put into html`...` is made safe, unless it is html itself.
export class Html { constructor(readonly text: string) {} toString(): string { return this.text; } }
type Part = Html | string | number | false | null | undefined | Fact<string> | Fact<number> | Part[];
const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const say = (p: Part): string => p === false || p === null || p === undefined ? "" : p instanceof Html ? p.text : Array.isArray(p) ? p.map(say).join("") : isSample(p) ? `${safe(String(p.value))}${TAG}` : safe(String(p));
/** The small mark beside every made-up fact. */
const TAG = '<sup class="smp">sample</sup>';
export const html = (s: TemplateStringsArray, ...v: Part[]): Html => new Html(s.reduce((out, x, i) => out + say(v[i - 1]) + x));
export const raw = (s: string): Html => new Html(s);
export const tag = (x: Fact<unknown>): Html => new Html(isSample(x) ? TAG : "");
export const inr = (paise: Fact<number>): string => `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(plain(paise) / 100)}`;

/** An address on this site. The build turns it into a real link, because one page and many pages need different ones. */
export const go = (page: string, at = ""): string => `{{go:${page}${at ? `#${at}` : ""}}}`;
export interface Page { id: string; title: string; about: string; body: () => Html; class?: string; script?: "book" | "my" }
