// Builds each prototype into one self-contained HTML file: the viewer, and the live app inside it.
import { mkdir } from "node:fs/promises";
import { SHEETS } from "../prototypes/shell/notes";

const OUT = "docs/design/prototype";
await mkdir(OUT, { recursive: true });
await mkdir("dist/app", { recursive: true });
const read = (p: string) => Bun.file(p).text();
// Text inside a script element must not contain the marks that end or nest one.
const safe = (s: string) => s.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--");
async function bundle(entry: string, minify: boolean, define: Record<string, string> = {}, format: "esm" | "iife" = "esm") {
  const r = await Bun.build({ entrypoints: [entry], target: "browser", format, minify, define: { "process.env.NODE_ENV": '"production"', ...define } });
  return safe(await r.outputs[0]!.text());
}
const labels = await read("prototypes/shared/labels.css");
const shellCss = await read("prototypes/shell/shell.css");
const shell = await read("prototypes/shell/index.html");

for (const [key, sheet] of Object.entries(SHEETS)) {
  const app = await read(`prototypes/${key}/index.html`);
  const fonts = /href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/.exec(app)?.[1] ?? "";
  const js = await bundle(`prototypes/${key}/app.tsx`, true);
  const css = (await read(`prototypes/${key}/style.css`)) + labels;
  const parts: Record<string, string> = {
    __TITLE__: `Skin Studio ${sheet.name}`,
    __ABOUT__: /name="claude:search" content="([^"]+)"/.exec(app)?.[1]?.concat(" Shown in a desktop and an iPhone frame, in light and dark.") ?? "",
    __NAME__: sheet.name.toLowerCase(), __SHELL_CSS__: shellCss, __APP_CSS__: css, __APP_JS__: js,
    __SHELL_JS__: await bundle("prototypes/shell/shell.ts", false, { PROTOTYPE: JSON.stringify(key), FONTS: JSON.stringify(fonts) }, "iife"),
  };
  const html = shell.replace(/__[A-Z_]+__/g, (k) => parts[k] ?? k);
  await Bun.write(`${OUT}/skinstudio-${key}-v2.html`, html);
  // The app alone, for the click-through checks.
  await Bun.write(`dist/app/${key}.html`, app.replace('<link rel="stylesheet" href="./style.css">', () => `<style>${css}</style>`).replace('<script type="module" src="./app.tsx"></script>', () => `<script type="module">${js}</script>`));
  console.log(`skinstudio-${key}-v2.html  ${(html.length / 1024).toFixed(0)} KB`);
}
