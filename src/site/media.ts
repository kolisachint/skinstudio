import list from "./media/media.json";
import { type Html, html, raw } from "./html";

// Pictures and films, by name. scripts/media.ts makes the files and media.json from the renders.
interface Pic { w: number; h: number; sizes: number[]; film?: number; blur: string }
export const media = list as unknown as Record<string, Pic>;
const file = (name: string): string => `{{media:${name}}}`;
const find = (n: string): Pic => { const p = media[n]; if (!p) throw new Error(`There is no picture called ${n}`); return p; };
/** `sizes` says how wide the picture stands on the screen, so a phone loads a small one. */
export function pic(name: string, alt: string, sizes = "100vw", o: { first?: boolean; class?: string } = {}): Html {
  const p = find(name), set = p.sizes.map((w) => `${file(`${name}-${w}.webp`)} ${w}w`).join(", ");
  return html`<img class="${o.class ?? ""}" src="${file(`${name}-${p.sizes[0]}.webp`)}" srcset="${set}" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${alt}" style="background:${p.blur}" ${raw(o.first ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"')}>`;
}
/** A silent film over its own first picture. It loads only when somebody reaches it, and stays a picture for people who want less motion or less data. */
export function film(name: string, alt: string, sizes = "100vw", o: { first?: boolean; steps?: boolean } = {}): Html {
  // A phone holds a tall screen. A film that fills the screen has its own cut for that.
  const tall = media[`${name}-tall`], image = pic(name, alt, sizes, o);
  return html`<div class="film" ${raw(o.steps ? "data-steps" : "")}>${tall ? html`<picture><source media="(max-width:600px)" srcset="${tall.sizes.map((w) => `${file(`${name}-tall-${w}.webp`)} ${w}w`).join(", ")}" sizes="100vw">${image}</picture>` : image}<video muted loop playsinline preload="none" aria-hidden="true" tabindex="-1" data-src="${file(`${name}.mp4`)}" ${raw(tall ? `data-tall="${file(`${name}-tall.mp4`)}"` : "")}></video><button class="hold" type="button" aria-label="Pause the film" hidden></button></div>`;
}
