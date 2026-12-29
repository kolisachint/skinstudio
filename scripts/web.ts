// Bundles the screens into one page. The server carries it inside, so there is nothing to fetch from other sites.
const read = (p: string) => Bun.file(p).text();
/** The small script that runs before anything is drawn. */
export async function firstScript(): Promise<string> { return (await (await Bun.build({ entrypoints: ["src/site/client/first.ts"], target: "browser", format: "iife", minify: true })).outputs[0]!.text()).trim(); }
export async function page(entry = "src/web/main.tsx"): Promise<string> {
  const r = await Bun.build({ entrypoints: [entry], target: "browser", format: "esm", minify: true, define: { "process.env.NODE_ENV": '"production"', WASM: '""' }, loader: { ".sql": "text" } });
  const js = (await r.outputs[0]!.text()).replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--").replaceAll("\uFFFD", "\\uFFFD"), font = Buffer.from(await Bun.file("src/web/font/gabarito-latin-wght-normal.woff2").arrayBuffer()).toString("base64");
  const first = await firstScript();
  const css = `@font-face{font-family:Gabarito;font-weight:400 900;font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2")}\n${await read("src/web/style.css")}`;
  return (await read("src/web/index.html")).replace("__FIRST__", () => first).replace("__CSS__", () => css).replace("__JS__", () => js);
}
const ABOUT = "A clinic management app to try, with invented people. Sign in as owner, doctor, reception, treatment staff or tenant doctor, then check people in, treat, bill, prescribe and count stock. Bright rooms and moving people on a dark or light ground.";
if (import.meta.main) {
  // "demo" makes the page that runs without a server, for trying the app in a browser.
  const demo = process.argv[2] === "demo", p = await page(demo ? "src/demo/main.ts" : undefined), to = demo ? "dist/skinstudio-demo.html" : "src/server/web.gen.html";
  await Bun.write(to, demo ? p.replace("<title>The Skin Studio</title>", `<title>Skin Studio app demo</title>\n<meta name="claude:search" content="${ABOUT}">`) : p);
  console.log(`${to}: ${(p.length / 1024).toFixed(0)} KB, ${(Bun.gzipSync(p).length / 1024).toFixed(0)} KB on the wire`);
}
