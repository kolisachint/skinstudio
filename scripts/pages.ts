// Builds each prototype into one self-contained HTML file: the viewer, and the live app inside it.
import { mkdir } from "node:fs/promises";
import { CHALLENGES, SHEETS } from "../prototypes/shell/notes";
import { ACCESS, ACCESS_NOTE, CHOICES, RULES, SYSTEMS } from "../prototypes/shell/rules";
import { USERS } from "../prototypes/shared/seed";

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
await Bun.write("CHALLENGES.md", `# Challenges to the spec

Each point names what the spec asks and what I suggest in its place. Nothing here is dropped or changed for good until the owner agrees.

${CHALLENGES.map((c, i) => `## ${i + 1}. ${c.title}\n\n- Spec: ${c.spec}\n- Instead: ${c.instead}\n- Status: ${c.here}`).join("\n\n")}

## What I read

- GST exemption and cosmetic surgery: https://cleartax.in/s/gst-doctors-medical-fees (dated January 2024)
- Kerala advance ruling on skin treatment, as reported: https://www.livelaw.in/amp/tax-cases/dermatological-treatments-for-psoriasis-and-skin-disorders-exempt-from-gst-kerala-aar-clarifies-517994
- Data protection rules and dates: https://www.legal500.com/firms/237811-saga-legal/c-india/news-and-developments/the-privacy-timer-starts-now-analysing-the-dpdp-rules-and-its-18-month-countdown
- Bun 1.5 and its compiler: https://bun.com/1.5

This is not tax or legal advice. Confirm the GST points with your CA and the privacy points with a lawyer.
`);

await Bun.write("docs/RULES.md", `# Who sees what, and the rules behind it

Checked on 28 and 29-12-2026. This is a product check, not legal advice. Most sources are news reports, guides or summaries of the official text, so confirm each point with the person named before real patients are entered.

## Who sees what

${ACCESS_NOTE}

| | ${USERS.map((u) => u.job).join(" | ")} |
|---|${USERS.map(() => "---").join("|")}|
${ACCESS.map((r) => `| ${r.join(" | ")} |`).join("\n")}

Treatment staff get their own login in the full build.

## Decisions for the owner

| Question | In the prototype | Why |
|---|---|---|
${CHOICES.map((x) => `| ${x.q} | ${x.now.replace(/^Now: /, "")} | ${x.why} |`).join("\n")}

## Rules

${RULES.map((x, i) => `### ${i + 1}. ${x.rule}\n\n- Status: ${x.status}\n- In the prototype: ${x.here}\n- In the full build: ${x.full}\n- Confirm with: ${x.ask}\n- Read: ${x.sources.map(([n, u]) => `[${n}](${u})`).join(", ")}`).join("\n\n")}

## How other systems do it

| System | What it does | Here |
|---|---|---|
${SYSTEMS.map((x) => `| [${x.name}](${x.source}) | ${x.does} | ${x.here} |`).join("\n")}
`);
