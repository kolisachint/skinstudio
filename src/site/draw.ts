import type { Crowd } from "../content/treatments";
import type { Doctor } from "../content/clinic";
import { type Html, html, raw } from "./html";

// Pictures made of code: portraits, crowds of dots and small icons.

/** A drawn sample portrait. It is clearly a drawing, so nobody takes it for a photo of a real doctor. */
export function portrait({ portrait: p, name }: Doctor): Html {
  const dark = "color-mix(in srgb,#2a0f20 22%," + p.skin + ")", back = p.style === "long" ? `<path d="M104 118c-6-62 28-88 56-88s62 26 56 88c-3 34 10 62 14 78-20 10-120 10-140 0 4-16 17-44 14-78z" fill="${p.hair}"/>` : p.style === "bun" ? `<circle cx="160" cy="36" r="24" fill="${p.hair}"/>` : "";
  const top = p.style === "short" ? `<path d="M108 118c-8-54 18-84 56-82 40 2 56 34 48 80-4-10-6-22-14-32-22 6-52 4-70-8-10 8-16 24-20 42z" fill="${p.hair}"/>` : p.style === "bun" ? `<path d="M106 124c-8-58 22-84 54-84s62 26 54 84c-4-28-18-48-42-60-22 22-48 26-58 32-4 8-6 16-8 28z" fill="${p.hair}"/>` : `<path d="M106 126c-8-60 20-88 54-88s62 28 54 88c-2-24-10-46-26-58-20 20-52 24-70 28-6 8-10 18-12 30z" fill="${p.hair}"/>`;
  return raw(`<svg class="portrait" viewBox="0 0 320 300" role="img" aria-label="Drawing that stands in for a photo of ${name}">
<g>${back}<path d="M138 168h44v44c0 14-44 14-44 0z" fill="${dark}"/><ellipse cx="160" cy="122" rx="46" ry="56" fill="${p.skin}"/><ellipse cx="113" cy="126" rx="8" ry="13" fill="${p.skin}"/><ellipse cx="207" cy="126" rx="8" ry="13" fill="${p.skin}"/>${p.beard ? `<path d="M115 128c2 34 18 56 45 56s43-22 45-56c-6 10-12 14-18 14-10-6-44-6-54 0-6 0-12-4-18-14z" fill="${p.hair}" opacity=".92"/><path d="M146 156q14 8 28 0" stroke="#c98a78" stroke-width="5" fill="none" stroke-linecap="round"/>` : `<path d="M142 150q18 15 36 0" stroke="#8c3b36" stroke-width="5" fill="none" stroke-linecap="round"/>`}
<path d="M132 104q10-7 19-2M169 102q10-5 19 2" stroke="${p.hair}" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="142" cy="119" r="4.600" fill="#24101c"/><circle cx="178" cy="119" r="4.600" fill="#24101c"/><path d="M160 120q-5 14 1 18" stroke="${dark}" stroke-width="4" fill="none" stroke-linecap="round"/>${p.glasses ? `<g fill="none" stroke="#3d1743" stroke-width="4"><circle cx="141" cy="119" r="16"/><circle cx="179" cy="119" r="16"/><path d="M157 117q3-3 6 0M125 116l-14-3M195 116l14-3"/></g>` : ""}${top}
<path d="M60 300c2-58 34-82 80-90l20 24 20-24c46 8 78 32 80 90z" fill="${p.coat}"/><path d="M138 210l22 26 22-26 8 10-20 80h-20l-20-80z" fill="var(--t)"/><path d="M138 210l-12 6 14 50 20-30zM182 210l12 6-14 50-20-30z" fill="${p.coat}" stroke="#3d174322" stroke-width="2"/><path d="M122 214c-10 40 0 62 14 66m62-66c10 30 6 46 0 54" stroke="#3d1743" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="198" cy="274" r="9" fill="#3d1743"/></g></svg>`);
}
/** One dot for each person in a study. */
export function crowd(c: Crowd): Html {
  const wide = c.of > 20 ? 10 : 10, dots = Array.from({ length: c.of }, (_, i) => `<i${i < c.yes ? ' class="y"' : ""} style="--n:${i}"></i>`).join("");
  return html`<figure class="crowd"><div class="dots" style="--w:${wide}" aria-hidden="true">${raw(dots)}</div><figcaption><b>${c.yes} of ${c.of}</b> ${c.say}</figcaption></figure>`;
}
const P: Record<string, string> = {
  next: "M5 12h14M13 6l6 6-6 6", back: "M19 12H5M11 6l-6 6 6 6", clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5.500l3.500 2", rupee: "M7 5h10M7 9h10M7 5h3.500a4 4 0 0 1 0 8H7l7 7", check: "M5 12.500 10 17.500 19.500 7", pin: "M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21M12 7.200a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5", phone: "M6 4h3l1.500 4.500-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2L20 15v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2",
  lock: "M6.500 11h11v9h-11zM9 11V8a3 3 0 0 1 6 0v3", paper: "M6 3h9l4 4v14H6zM9 11h7M9 15h7M9 7h3", shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5", person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.500 20c.8-3.600 3.800-5.500 7.500-5.500s6.700 1.900 7.500 5.500", diary: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4", stop: "M8 5v14M16 5v14", play: "M8 5l11 7-11 7z", hand: "M8 12V6a1.500 1.500 0 0 1 3 0v5V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8c0 4-2.500 7-6 7s-4.500-1.500-7-6.500c-.6-1.300 1-2.300 2-1.200z",
};
export const icon = (n: string): Html => raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] ?? ""}"/></svg>`);
