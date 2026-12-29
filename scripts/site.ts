// Builds the website from src/content and src/site.
//   bun scripts/site.ts          dist/site   for the clinic's own server, next to the app
//   bun scripts/site.ts pages    dist/pages  a prototype that needs no server: website, app and patient page with made-up people
//   bun scripts/site.ts one      dist/one    the same in as few files as possible, for a private claude.ai page
//   bun scripts/site.ts dev      builds "pages" and serves it, again after every change
//   bun scripts/site.ts design   dist/skinstudio-site.html, one file for docs/design/prototype: phone and desktop, light and dark
//   bun scripts/site.ts list     docs/CLINIC_LIST.md, what is still a sample
import { mkdir, readdir, rm } from "node:fs/promises";
import { samples } from "../src/content/sample";
import { around, pages } from "../src/site/shell";
import { page as appPage } from "./web";

type Kind = "site" | "pages" | "one";
const MEDIA = "src/site/media", hash = (d: Uint8Array | string) => new Bun.CryptoHasher("sha256").update(d).digest("hex").slice(0, 8);
const small = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n/g, "").trim(), safe = (js: string) => js.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--").replaceAll("\uFFFD", "\\uFFFD");
const JS = { target: "browser", minify: true, loader: { ".sql": "text" } } as const;
const defines = (k: Kind, wasm = "") => ({ "process.env.NODE_ENV": '"production"', DEMO: String(k !== "site"), PROTOTYPE: String(k !== "site"), ONE_PAGE: String(k === "one"), APP: JSON.stringify(`../app/${process.env["FILES"] ? "index.html" : ""}`), WASM: JSON.stringify(wasm) });
async function script(entry: string, k: Kind, format: "iife" | "esm" = "esm"): Promise<string> {
  const r = await Bun.build({ ...JS, entrypoints: [entry], format, define: defines(k) });
  return safe(await r.outputs[0]!.text());
}
export async function build(k: Kind): Promise<string> {
  // Some hosts do not open a folder by itself. FILES=1 writes the name of the file into every link.
  const index = process.env["FILES"] ? "index.html" : "", out = `dist/${k}`, t = performance.now(), proto = k !== "site", put = async (name: string, data: string | Uint8Array | Blob) => { await Bun.write(`${out}/${name}`, data as string); return name; };
  await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
  // Every file carries a print of what is in it, so a browser may keep it for ever.
  const keep = async (from: string) => { const f = Bun.file(from), data = new Uint8Array(await f.arrayBuffer()), base = from.split("/").at(-1) ?? "", dot = base.lastIndexOf("."); return [base, await put(k === "one" ? `media/${base}` : `assets/${base.slice(0, dot)}-${hash(data)}${base.slice(dot)}`, data)] as const; };
  const media = new Map(await Promise.all((await readdir(MEDIA)).filter((f) => /\.(webp|mp4)$/.test(f)).map((f) => keep(`${MEDIA}/${f}`))));
  const font = "src/web/font/gabarito-latin-wght-normal.woff2", fontAt = k === "one" ? `data:font/woff2;base64,${Buffer.from(await Bun.file(font).arrayBuffer()).toString("base64")}` : (await keep(font))[1], css = small(await Bun.file("src/site/style.css").text());
  const fill = (h: string, up: string) => h.replace(/\{\{(\w+)(?::([^}#]*)(?:#([^}]*))?)?\}\}/g, (_, what: string, a = "", at = "") => {
    if (what === "font") return (k === "one" ? "" : up) + fontAt;
    if (what === "media") { const m = media.get(a); if (!m) throw new Error(`Missing picture: ${a}`); return up + m; }
    if (a === "app") return k === "one" ? "#app" : `${up}app/${index}${proto && at ? `#${at}` : ""}`;
    if (!pages.some((p) => p.id === a)) throw new Error(`A link leads to a page that does not exist: ${a}`);
    if (k === "one") return at ? `#${a}-at-${at}` : `#${a}`;
    return `${up || "./"}${a === "home" ? "" : `${a}/`}${index}${at ? `#${at}` : ""}`;
  });
  const first = (await script("src/site/client/first.ts", k, "iife")).trim();
  const icon = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='10' fill='%233d1743'/%3E%3Ccircle cx='16' cy='16' r='8' fill='%23ffb45e'/%3E%3C/svg%3E">`;
  const page = (o: { title: string; about: string; class: string; up: string; body: string; scripts: string; more?: string }) => fill(`<!DOCTYPE html>
<html lang="en-IN"><head><meta charset="utf-8"><title>${o.title}</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="description" content="${o.about}">${proto ? '<meta name="robots" content="noindex, nofollow, noarchive">' : ""}<meta name="theme-color" content="#3d1743">${icon}${o.more ?? ""}<script>${first}</script>${k === "one" ? "" : '<link rel="preload" href="{{font}}" as="font" type="font/woff2" crossorigin>'}<style>${css}${proto ? "" : ".demo-only{display:none}"}</style></head>
<body class="${o.class}">${o.body}${o.scripts}</body></html>`, o.up);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  if (k === "one") {
    const [site, book, my] = await Promise.all(["site", "book", "my"].map((n) => script(`src/site/client/${n}.ts`, k)));
    const sheets = pages.map((p) => `<template data-page="${p.id}" data-title="${esc(p.title)}" data-class="${p.class ?? ""}">${p.body()}</template>`).join("\n");
    const about = `<meta name="claude:search" content="Prototype of a public website for a skin clinic, with sample details. Read how each treatment works with short films, see prices and doctors, ask for a visit, and open the clinic app and patient pages behind it. Warm pinks and plum, large rounded pictures.">`;
    const whole = page({ title: "Skin Studio website", about: "Prototype of the public website, with sample details.", class: "home", up: "", body: `${around("", true)}`, scripts: `${sheets}<script type="module">${site}</script><script type="module">${book}</script>`, more: about });
    // The first page is there before any script runs.
    const start = pages[0]!, html = whole.replace('<main id="main"></main>', () => `<main id="main">${fill(String(start.body()), "")}</main>`);
    const mine = pages.find((p) => p.id === "my")!;
    await Promise.all([put("index.html", html), put("view.html", html), put("app.html", (await appPage("src/demo/main.ts")).replace("<head>", '<head>\n<meta name="robots" content="noindex">')), put("my.html", page({ title: mine.title, about: mine.about, class: "", up: "", body: `<main id="main">${mine.body()}</main>`, scripts: `<script type="module">${my}</script>` }))]);
  } else {
    const wasm = proto ? (await keep("node_modules/sql.js/dist/sql-wasm-browser.wasm"))[1] : "";
    // Every page needs only one small file. The app and the patient's page share the engine of the prototype, in parts that load when needed.
    const make = (names: string[], splitting: boolean) => Bun.build({ ...JS, entrypoints: names, format: "esm", splitting, define: defines(k, wasm ? `../${wasm}` : ""), naming: { entry: "[name]-[hash].[ext]", chunk: "part-[hash].[ext]" } });
    const built = await Promise.all([make(["src/site/client/site.ts"], false), make(["src/site/client/book.ts"], false), make(["src/site/client/my.ts", ...(proto ? ["src/demo/main.ts"] : [])], true)]);
    const js = new Map(await Promise.all(built.flatMap((r) => r.outputs).map(async (o) => [o.path.replace(/^\.\//, ""), safe(await o.text())] as const)));
    for (const [n, s] of js) await put(`assets/${n}`, s);
    const named = (n: string) => [...js.keys()].find((x) => x.startsWith(`${n}-`)) ?? "";
    /** Everything a script needs at once, so the browser asks for all of it in one go. */
    const needs = (n: string, deep: boolean, seen = new Set<string>()): Set<string> => { if (!seen.has(n)) { seen.add(n); for (const m of (js.get(n) ?? "").matchAll(deep ? /["']\.\/([\w-]+\.js)["']/g : /(?:from|import)\s*["']\.\/([\w-]+\.js)["']/g)) needs(m[1] ?? "", deep, seen); } return seen; };
    const load = (n: string, up: string, deep = false) => `${[...needs(named(n), deep)].slice(1).map((x) => `<link rel="modulepreload" href="${up}assets/${x}">`).join("")}<script type="module" src="${up}assets/${named(n)}"></script>`;
    for (const p of pages) {
      const up = p.id === "home" ? "" : "../", body = String(around(p.body(), proto, p.id));
      await put(p.id === "home" ? "index.html" : `${p.id}/index.html`, page({ title: p.id === "home" ? p.title : `${p.title}, The Skin Studio`, about: esc(p.about), class: p.class ?? "", up, body, scripts: load("site", up) + (p.script ? load(p.script, up) : "") }));
    }
    if (proto) {
      const app = (await Bun.file("src/web/index.html").text()).replace(/<script type="module">__JS__<\/script>/, "").replace("__FIRST__", () => first);
      const face = `@font-face{font-family:Gabarito;font-weight:400 900;font-display:swap;src:url(../${fontAt}) format("woff2")}\n`, style = await put(`assets/app-${hash(await Bun.file("src/web/style.css").text())}.css`, face.replace("../assets/", "") + small(await Bun.file("src/web/style.css").text()));
      await put("app/index.html", app.replace("<style>__CSS__</style>", `<link rel="stylesheet" href="../${style}">`).replace("<head>", '<head>\n<meta name="robots" content="noindex, nofollow">').replace("</head>", `<link rel="preload" href="../${wasm}" as="fetch" crossorigin>${load("main", "../", true)}</head>`));
      await put(".nojekyll", "");
      await put("404.html", page({ title: "Not found, The Skin Studio", about: "This page does not exist.", class: "", up: "", body: `<main class="wrap top"><h1>This page does not exist</h1><p class="lead"><a href="./">Go to the first page</a></p></main>`, scripts: "" }));
    }
  }
  return `${out}: ${pages.length} pages in ${Math.round(performance.now() - t)} ms`;
}
/** One file that holds the design: every page and picture, without the films, on phone and desktop, light and dark. */
export async function design(): Promise<string> {
  await build("one");
  const pics = new Map<string, string>(), sizes = JSON.parse(await Bun.file(`${MEDIA}/media.json`).text()) as Record<string, { sizes: number[] }>;
  let page = (await Bun.file("dist/one/view.html").text()).replace(/<source [^>]*>/g, "").replace(/ (srcset|sizes|data-src|data-tall|data-app|data-key)="[^"]*"/g, "").replaceAll('href="#app"', 'href="#team"');
  for (const m of new Set([...page.matchAll(/src="media\/([\w-]+)-\d+\.webp"/g)].map((x) => x[1] ?? ""))) { const w = sizes[m]?.sizes.find((x) => x >= 800) ?? sizes[m]?.sizes.at(-1); pics.set(m, Buffer.from(await Bun.file(`${MEDIA}/${m}-${w}.webp`).arrayBuffer()).toString("base64")); }
  page = page.replace(/src="media\/([\w-]+)-\d+\.webp"/g, 'src="[[$1]]"');
  const pack = (s: string) => JSON.stringify(s).replaceAll("</", "<\\/").replaceAll("<!--", "<\\!--"), views = [["desktop", 1280, "light"], ["phone", 390, "light"], ["desktop", 1280, "dark"], ["phone", 390, "dark"]];
  await Bun.write("dist/skinstudio-site.html", `<!DOCTYPE html>
<html lang="en-IN"><head><meta charset="utf-8"><title>Skin Studio website, design</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<style>:root{color-scheme:light dark;--s:clamp(.26,calc((100vw - 110px)/1700px),.66)}body{margin:0;background:light-dark(#e9dfe4,#120615);color:light-dark(#2b0f2e,#fff1f1);font:17px/1.4 system-ui,sans-serif}header{position:sticky;top:0;display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;padding:12px 24px;background:#3d1743;color:#fff1f1;z-index:2}header b{font-size:19px}select{font:inherit;padding:8px 12px;border-radius:12px;border:0;background:#fff;color:#2b0f2e}main{display:grid;grid-template-columns:auto auto;gap:28px;justify-content:center;padding:28px}figure{margin:0;display:grid;gap:8px;justify-items:center;overflow:hidden}iframe{border:0;height:900px;transform-origin:0 0;scale:var(--s);margin-bottom:calc(900px*(var(--s) - 1));border-radius:32px}</style></head>
<body><header><b>Skin Studio website, version 1</b><label>Page <select>${pages.map((p) => `<option value="${p.id}">${p.id === "home" ? "First page" : p.title}</option>`).join("")}</select></label><span>All details marked "sample" are made up. The films are in src/site/media.</span></header>
<main>${views.map(([v, w, look]) => `<figure><iframe name="skin-view:${look}" title="${v}, ${look}" style="width:${w}px;margin-right:calc(${w}px*(var(--s) - 1))"></iframe><figcaption>${v === "phone" ? "Phone" : "Desktop"}, ${look}</figcaption></figure>`).join("")}</main>
<script>const PICS=${JSON.stringify(Object.fromEntries(pics))},PAGE=${pack(page)};
const url=(d,t)=>URL.createObjectURL(new Blob([d],{type:t})),pic={};for(const k in PICS)pic[k]=url(Uint8Array.from(atob(PICS[k]),c=>c.charCodeAt(0)),"image/webp");
const page=url(PAGE.replace(/\\[\\[([\\w-]+)\\]\\]/g,(_,k)=>pic[k]),"text/html"),pick=document.querySelector("select"),show=()=>{for(const f of document.querySelectorAll("iframe"))f.src=page+"#"+pick.value};
pick.onchange=()=>{location.hash=pick.value;show()};pick.value=location.hash.slice(1)||"home";show()</script></body></html>`);
  return `dist/skinstudio-site.html: ${Math.round(Bun.file("dist/skinstudio-site.html").size / 1024)} KB`;
}
if (import.meta.main) {
  const what = process.argv[2] ?? "site";
  if (what === "list") {
    for (const p of pages) p.body(); // Some samples stand in the pages themselves.
    const l = samples(), say = (v: unknown): string => typeof v === "object" && v !== null && "name" in v ? String((v as { name: string }).name) : String(v);
    await Bun.write("docs/CLINIC_LIST.md", `# What the clinic must send\n\nEverything on the website that is still made up. Each line is a \`sample(...)\` in \`src/content\`. Write the real value there, without \`sample\`, and the mark on the website goes away.\n\n| What we need | What stands there now |\n|---|---|\n${l.map((s) => `| ${s.need} | ${[...new Set(s.now.map(say))].slice(0, 4).join("; ").replaceAll("|", "/")}${new Set(s.now.map(say)).size > 4 ? "; and more" : ""} |`).join("\n")}\n\nAlso needed: a doctor of the clinic reads every medical text in \`src/content/treatments.ts\`, and a lawyer reads the website against the advertising rules of October 2026.\n`);
    console.log(`docs/CLINIC_LIST.md: ${l.length} things are still samples`);
  } else if (what === "design") console.log(await design());
  else if (what === "dev") {
    const { watch } = await import("node:fs"), { openSite } = await import("../src/server/site");
    console.log(await build("pages"));
    let site = openSite("dist/pages");
    Bun.serve({ port: 4190, fetch: (r) => site?.(r, new URL(r.url).pathname) ?? new Response("Not found", { status: 404 }) });
    let wait: Timer | undefined;
    // A change in the pages needs a fresh process, because a loaded file stays as it was.
    for (const d of ["src", "scripts"]) watch(d, { recursive: true }, () => { clearTimeout(wait); wait = setTimeout(() => { const p = Bun.spawnSync(["bun", "scripts/site.ts", "pages"], { stdout: "inherit", stderr: "inherit" }); if (p.success) site = openSite("dist/pages"); }, 80); });
    console.log("http://localhost:4190");
  } else console.log(await build(what as Kind));
}
